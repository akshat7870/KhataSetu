<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Product;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

class OfflineSyncService
{
    public function __construct(
        private readonly InvoiceService $invoiceService
    ) {}

    /**
     * Sync offline-created bills idempotently using client_uuid and assign sequential server invoice numbers.
     *
     * @param  list<array<string, mixed>>  $billsPayload
     * @return list<array<string, mixed>>
     */
    public function syncBills(int $companyId, int $createdByUserId, array $billsPayload): array
    {
        $syncResults = [];

        foreach ($billsPayload as $billInput) {
            $clientUuid = (string) $billInput['client_uuid'];

            $existingInvoice = Invoice::query()
                ->withTrashed()
                ->where('client_uuid', $clientUuid)
                ->first();

            if ($existingInvoice !== null) {
                $syncResults[] = [
                    'status' => 'success',
                    'client_uuid' => $clientUuid,
                    'server_invoice_number' => $existingInvoice->invoice_number,
                    'duplicate' => true,
                ];

                continue;
            }

            try {
                // Clear any offline-only placeholder invoice number so the server assigns the official sequence.
                unset($billInput['invoice_number']);

                $createdInvoice = $this->invoiceService->createInvoice(
                    companyId: $companyId,
                    createdByUserId: $createdByUserId,
                    payload: $billInput
                );

                $syncResults[] = [
                    'status' => 'success',
                    'client_uuid' => $clientUuid,
                    'server_invoice_number' => $createdInvoice->invoice_number,
                    'duplicate' => false,
                ];
            } catch (ValidationException $exception) {
                $syncResults[] = [
                    'status' => 'failed',
                    'client_uuid' => $clientUuid,
                    'message' => $exception->getMessage(),
                    'errors' => $exception->errors(),
                ];
            }
        }

        return $syncResults;
    }

    /**
     * Return full or delta masters (products and customers) updated since last_synced_at.
     *
     * @return array<string, mixed>
     */
    public function fetchUpdatedMasters(?string $lastSyncedAt = null, bool $includeCostPrice = false): array
    {
        $serverSyncedAt = now()->toIso8601String();
        $parsedTimestamp = $lastSyncedAt !== null ? Carbon::parse($lastSyncedAt) : null;

        $productsQuery = Product::query()->with('images')->orderBy('updated_at');
        $customersQuery = Customer::query()->orderBy('updated_at');

        if ($parsedTimestamp !== null) {
            $productsQuery->withTrashed()->where('updated_at', '>', $parsedTimestamp);
            $customersQuery->withTrashed()->where('updated_at', '>', $parsedTimestamp);
        }

        $products = $productsQuery->get();

        if (! $includeCostPrice) {
            $products->makeHidden('purchase_price');
        }

        return [
            'server_synced_at' => $serverSyncedAt,
            'products' => $products,
            'customers' => $customersQuery->get(),
        ];
    }
}
