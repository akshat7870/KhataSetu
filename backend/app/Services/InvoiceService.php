<?php

namespace App\Services;

use App\Enums\InvoiceStatus;
use App\Enums\LedgerEntryType;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\Ledger;
use App\Models\Product;
use App\Support\DecimalCalculator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InvoiceService
{
    public function __construct(
        private readonly AuditLogService $auditLogService
    ) {}

    public function createInvoice(int $companyId, int $createdByUserId, array $payload): Invoice
    {
        return DB::transaction(function () use ($companyId, $createdByUserId, $payload): Invoice {
            $company = Company::query()->lockForUpdate()->findOrFail($companyId);
            $customer = Customer::query()->lockForUpdate()->findOrFail($payload['customer_id']);

            $invoiceNumber = ! empty($payload['invoice_number'])
                ? $payload['invoice_number']
                : $this->generateNextInvoiceNumber($company, (string) $payload['invoice_date']);

            $placeOfSupplyStateCode = $payload['place_of_supply_state_code'] ?? $customer->state_code;

            // Same state splits GST equally into CGST + SGST; different state applies IGST.
            $isInterState = $company->state_code !== null
                && $placeOfSupplyStateCode !== null
                && $company->state_code !== $placeOfSupplyStateCode;

            $calculationResult = $this->prepareLineItemsAndDeductStock(
                companyId: $companyId,
                itemsPayload: $payload['items'],
                isInterState: $isInterState
            );

            $totals = $calculationResult['totals'];
            $paidAmount = DecimalCalculator::format($payload['paid_amount'] ?? '0.00');
            $invoiceStatus = $this->resolveInvoiceStatus($totals['total_amount'], $paidAmount);

            $invoice = Invoice::query()->create([
                'company_id' => $companyId,
                'customer_id' => $customer->id,
                'created_by_user_id' => $createdByUserId,
                'client_uuid' => $payload['client_uuid'] ?? null,
                'invoice_number' => $invoiceNumber,
                'invoice_date' => $payload['invoice_date'],
                'due_date' => $payload['due_date'] ?? null,
                'place_of_supply_state_code' => $placeOfSupplyStateCode,
                'is_inter_state' => $isInterState,
                'subtotal_amount' => $totals['subtotal_amount'],
                'discount_amount' => $totals['discount_amount'],
                'taxable_amount' => $totals['taxable_amount'],
                'cgst_amount' => $totals['cgst_amount'],
                'sgst_amount' => $totals['sgst_amount'],
                'igst_amount' => $totals['igst_amount'],
                'total_tax_amount' => $totals['total_tax_amount'],
                'total_amount' => $totals['total_amount'],
                'paid_amount' => $paidAmount,
                'status' => $invoiceStatus,
                'notes' => $payload['notes'] ?? null,
            ]);

            $this->persistLineItems($invoice, $calculationResult['line_items']);
            $this->recordCustomerLedgerEntries($customer, $invoice, $createdByUserId, $paidAmount);

            $this->auditLogService->record(
                action: 'invoice.created',
                auditable: $invoice,
                newValues: [
                    'invoice_number' => $invoice->invoice_number,
                    'client_uuid' => $invoice->client_uuid,
                    'total_amount' => $invoice->total_amount,
                    'status' => $invoice->status->value,
                ],
                companyId: $companyId,
                userId: $createdByUserId
            );

            return $invoice->load(['items', 'customer', 'company']);
        });
    }

    public function updateInvoice(int $companyId, int $updatedByUserId, int $invoiceId, array $payload): Invoice
    {
        return DB::transaction(function () use ($companyId, $updatedByUserId, $invoiceId, $payload): Invoice {
            $invoice = Invoice::query()->with('items')->lockForUpdate()->findOrFail($invoiceId);

            if ($invoice->status === InvoiceStatus::Cancelled) {
                throw ValidationException::withMessages([
                    'invoice' => ['Cancelled invoices cannot be edited.'],
                ]);
            }

            $previousSnapshot = [
                'customer_id' => $invoice->customer_id,
                'total_amount' => $invoice->total_amount,
                'paid_amount' => $invoice->paid_amount,
                'status' => $invoice->status->value,
            ];

            $this->restoreStockForInvoiceItems($invoice);
            $this->reverseCustomerBalanceForInvoice($invoice);

            $invoice->items()->delete();
            $invoice->ledgers()->delete();

            $company = Company::query()->findOrFail($companyId);
            $customerId = $payload['customer_id'] ?? $invoice->customer_id;
            $customer = Customer::query()->lockForUpdate()->findOrFail($customerId);

            $placeOfSupplyStateCode = $payload['place_of_supply_state_code']
                ?? $customer->state_code
                ?? $invoice->place_of_supply_state_code;

            $isInterState = $company->state_code !== null
                && $placeOfSupplyStateCode !== null
                && $company->state_code !== $placeOfSupplyStateCode;

            $calculationResult = $this->prepareLineItemsAndDeductStock(
                companyId: $companyId,
                itemsPayload: $payload['items'],
                isInterState: $isInterState
            );

            $totals = $calculationResult['totals'];
            $paidAmount = DecimalCalculator::format($payload['paid_amount'] ?? $invoice->paid_amount);
            $invoiceStatus = $this->resolveInvoiceStatus($totals['total_amount'], $paidAmount);

            $invoice->fill([
                'customer_id' => $customer->id,
                'invoice_date' => $payload['invoice_date'] ?? $invoice->invoice_date,
                'due_date' => $payload['due_date'] ?? $invoice->due_date,
                'place_of_supply_state_code' => $placeOfSupplyStateCode,
                'is_inter_state' => $isInterState,
                'subtotal_amount' => $totals['subtotal_amount'],
                'discount_amount' => $totals['discount_amount'],
                'taxable_amount' => $totals['taxable_amount'],
                'cgst_amount' => $totals['cgst_amount'],
                'sgst_amount' => $totals['sgst_amount'],
                'igst_amount' => $totals['igst_amount'],
                'total_tax_amount' => $totals['total_tax_amount'],
                'total_amount' => $totals['total_amount'],
                'paid_amount' => $paidAmount,
                'status' => $invoiceStatus,
                'notes' => array_key_exists('notes', $payload) ? $payload['notes'] : $invoice->notes,
            ]);
            $invoice->save();

            $this->persistLineItems($invoice, $calculationResult['line_items']);
            $this->recordCustomerLedgerEntries($customer, $invoice, $updatedByUserId, $paidAmount);

            $this->auditLogService->record(
                action: 'invoice.updated',
                auditable: $invoice,
                oldValues: $previousSnapshot,
                newValues: [
                    'customer_id' => $invoice->customer_id,
                    'total_amount' => $invoice->total_amount,
                    'paid_amount' => $invoice->paid_amount,
                    'status' => $invoice->status->value,
                ],
                companyId: $companyId,
                userId: $updatedByUserId
            );

            return $invoice->load(['items', 'customer', 'company']);
        });
    }

    public function deleteInvoice(int $companyId, int $deletedByUserId, int $invoiceId): void
    {
        DB::transaction(function () use ($companyId, $deletedByUserId, $invoiceId): void {
            $invoice = Invoice::query()->with('items')->lockForUpdate()->findOrFail($invoiceId);

            $previousSnapshot = [
                'invoice_number' => $invoice->invoice_number,
                'customer_id' => $invoice->customer_id,
                'total_amount' => $invoice->total_amount,
                'status' => $invoice->status->value,
            ];

            $this->restoreStockForInvoiceItems($invoice);
            $customer = $this->reverseCustomerBalanceForInvoice($invoice);

            $netAdjustment = DecimalCalculator::subtract($invoice->total_amount, $invoice->paid_amount);

            if (DecimalCalculator::compare($netAdjustment, '0.00') !== 0) {
                Ledger::query()->create([
                    'company_id' => $companyId,
                    'customer_id' => $customer->id,
                    'invoice_id' => $invoice->id,
                    'created_by_user_id' => $deletedByUserId,
                    'entry_type' => LedgerEntryType::Credit,
                    'amount' => $netAdjustment,
                    'balance_after' => $customer->current_balance,
                    'reference_type' => 'invoice_cancellation',
                    'reference_number' => $invoice->invoice_number,
                    'entry_date' => now()->toDateString(),
                    'description' => "Reversal for deleted invoice {$invoice->invoice_number}",
                ]);
            }

            $invoice->status = InvoiceStatus::Cancelled;
            $invoice->save();
            $invoice->delete();

            $this->auditLogService->record(
                action: 'invoice.deleted',
                auditable: $invoice,
                oldValues: $previousSnapshot,
                companyId: $companyId,
                userId: $deletedByUserId
            );
        });
    }

    private function generateNextInvoiceNumber(Company $company, string $invoiceDate): string
    {
        $sequenceNumber = (int) ($company->next_invoice_sequence ?? 1);
        $prefix = $company->invoice_prefix ?: 'INV';
        $yearSegment = date('Y', strtotime($invoiceDate));

        $formattedNumber = sprintf('%s-%s-%04d', $prefix, $yearSegment, $sequenceNumber);

        $company->next_invoice_sequence = $sequenceNumber + 1;
        $company->save();

        return $formattedNumber;
    }

    /**
     * @return array{line_items: list<array<string, mixed>>, totals: array<string, string>}
     */
    private function prepareLineItemsAndDeductStock(int $companyId, array $itemsPayload, bool $isInterState): array
    {
        $subtotalAmount = '0.00';
        $totalDiscountAmount = '0.00';
        $totalTaxableAmount = '0.00';
        $totalCgstAmount = '0.00';
        $totalSgstAmount = '0.00';
        $totalIgstAmount = '0.00';
        $preparedLineItems = [];

        foreach ($itemsPayload as $itemInput) {
            $product = Product::query()->lockForUpdate()->findOrFail($itemInput['product_id']);
            $quantity = DecimalCalculator::format($itemInput['quantity']);

            if (DecimalCalculator::compare((string) $product->stock_quantity, $quantity) < 0) {
                throw ValidationException::withMessages([
                    'items' => ["Insufficient stock for product {$product->name}."],
                ]);
            }

            $unitPrice = DecimalCalculator::format($itemInput['unit_price'] ?? $product->selling_price);
            $lineDiscount = DecimalCalculator::format($itemInput['discount_amount'] ?? '0.00');
            $lineSubtotal = DecimalCalculator::multiply($quantity, $unitPrice);
            $rawTaxableAmount = DecimalCalculator::subtract($lineSubtotal, $lineDiscount);
            $taxableAmount = DecimalCalculator::compare($rawTaxableAmount, '0.00') < 0 ? '0.00' : $rawTaxableAmount;

            $gstPercent = DecimalCalculator::format((string) $product->gst_percent);
            $taxSplit = $this->calculateGstSplit($taxableAmount, $gstPercent, $isInterState);
            $lineTaxSum = DecimalCalculator::add($taxSplit['cgst'], DecimalCalculator::add($taxSplit['sgst'], $taxSplit['igst']));
            $lineTotal = DecimalCalculator::add($taxableAmount, $lineTaxSum);

            $product->stock_quantity = DecimalCalculator::subtract((string) $product->stock_quantity, $quantity);
            $product->save();

            $subtotalAmount = DecimalCalculator::add($subtotalAmount, $lineSubtotal);
            $totalDiscountAmount = DecimalCalculator::add($totalDiscountAmount, $lineDiscount);
            $totalTaxableAmount = DecimalCalculator::add($totalTaxableAmount, $taxableAmount);
            $totalCgstAmount = DecimalCalculator::add($totalCgstAmount, $taxSplit['cgst']);
            $totalSgstAmount = DecimalCalculator::add($totalSgstAmount, $taxSplit['sgst']);
            $totalIgstAmount = DecimalCalculator::add($totalIgstAmount, $taxSplit['igst']);

            $preparedLineItems[] = [
                'company_id' => $companyId,
                'product_id' => $product->id,
                'product_name' => $product->name,
                'hsn_sac_code' => $product->hsn_sac_code,
                'batch_number' => $product->batch_number,
                'quantity' => $quantity,
                'unit_price' => $unitPrice,
                'discount_amount' => $lineDiscount,
                'taxable_amount' => $taxableAmount,
                'gst_percent' => $gstPercent,
                'cgst_amount' => $taxSplit['cgst'],
                'sgst_amount' => $taxSplit['sgst'],
                'igst_amount' => $taxSplit['igst'],
                'line_total' => $lineTotal,
            ];
        }

        $totalTaxAmount = DecimalCalculator::add(
            $totalCgstAmount,
            DecimalCalculator::add($totalSgstAmount, $totalIgstAmount)
        );

        return [
            'line_items' => $preparedLineItems,
            'totals' => [
                'subtotal_amount' => $subtotalAmount,
                'discount_amount' => $totalDiscountAmount,
                'taxable_amount' => $totalTaxableAmount,
                'cgst_amount' => $totalCgstAmount,
                'sgst_amount' => $totalSgstAmount,
                'igst_amount' => $totalIgstAmount,
                'total_tax_amount' => $totalTaxAmount,
                'total_amount' => DecimalCalculator::add($totalTaxableAmount, $totalTaxAmount),
            ],
        ];
    }

    /**
     * @return array{cgst: string, sgst: string, igst: string}
     */
    private function calculateGstSplit(string $taxableAmount, string $gstPercent, bool $isInterState): array
    {
        $totalLineTax = DecimalCalculator::percentage($taxableAmount, $gstPercent);

        if ($isInterState) {
            return [
                'cgst' => '0.00',
                'sgst' => '0.00',
                'igst' => $totalLineTax,
            ];
        }

        $cgstAmount = DecimalCalculator::divideByTwo($totalLineTax);
        $sgstAmount = DecimalCalculator::subtract($totalLineTax, $cgstAmount);

        return [
            'cgst' => $cgstAmount,
            'sgst' => $sgstAmount,
            'igst' => '0.00',
        ];
    }

    private function persistLineItems(Invoice $invoice, array $lineItems): void
    {
        foreach ($lineItems as $lineItemAttributes) {
            $lineItemAttributes['invoice_id'] = $invoice->id;
            InvoiceItem::query()->create($lineItemAttributes);
        }
    }

    private function restoreStockForInvoiceItems(Invoice $invoice): void
    {
        foreach ($invoice->items as $existingItem) {
            $product = Product::query()->withTrashed()->lockForUpdate()->find($existingItem->product_id);

            if ($product !== null) {
                $product->stock_quantity = DecimalCalculator::add(
                    (string) $product->stock_quantity,
                    (string) $existingItem->quantity
                );
                $product->save();
            }
        }
    }

    private function reverseCustomerBalanceForInvoice(Invoice $invoice): Customer
    {
        $customer = Customer::query()->lockForUpdate()->findOrFail($invoice->customer_id);
        $outstandingInvoiceAmount = DecimalCalculator::subtract(
            (string) $invoice->total_amount,
            (string) $invoice->paid_amount
        );

        $customer->current_balance = DecimalCalculator::subtract(
            (string) $customer->current_balance,
            $outstandingInvoiceAmount
        );
        $customer->save();

        return $customer;
    }

    private function resolveInvoiceStatus(string $totalAmount, string $paidAmount): InvoiceStatus
    {
        if (DecimalCalculator::compare($paidAmount, $totalAmount) >= 0 && DecimalCalculator::compare($totalAmount, '0.00') > 0) {
            return InvoiceStatus::Paid;
        }

        if (DecimalCalculator::compare($paidAmount, '0.00') > 0) {
            return InvoiceStatus::PartiallyPaid;
        }

        return InvoiceStatus::Issued;
    }

    private function recordCustomerLedgerEntries(
        Customer $customer,
        Invoice $invoice,
        int $createdByUserId,
        string $paidAmount
    ): void {
        $balanceAfterInvoice = DecimalCalculator::add((string) $customer->current_balance, (string) $invoice->total_amount);

        Ledger::query()->create([
            'company_id' => $invoice->company_id,
            'customer_id' => $customer->id,
            'invoice_id' => $invoice->id,
            'created_by_user_id' => $createdByUserId,
            'entry_type' => LedgerEntryType::Debit,
            'amount' => $invoice->total_amount,
            'balance_after' => $balanceAfterInvoice,
            'reference_type' => 'invoice',
            'reference_number' => $invoice->invoice_number,
            'entry_date' => $invoice->invoice_date,
            'description' => "Sales invoice {$invoice->invoice_number}",
        ]);

        $finalBalance = $balanceAfterInvoice;

        if (DecimalCalculator::compare($paidAmount, '0.00') > 0) {
            $finalBalance = DecimalCalculator::subtract($balanceAfterInvoice, $paidAmount);

            Ledger::query()->create([
                'company_id' => $invoice->company_id,
                'customer_id' => $customer->id,
                'invoice_id' => $invoice->id,
                'created_by_user_id' => $createdByUserId,
                'entry_type' => LedgerEntryType::Credit,
                'amount' => $paidAmount,
                'balance_after' => $finalBalance,
                'reference_type' => 'payment',
                'reference_number' => $invoice->invoice_number,
                'entry_date' => $invoice->invoice_date,
                'description' => "Payment received against {$invoice->invoice_number}",
            ]);
        }

        $customer->current_balance = $finalBalance;
        $customer->save();
    }
}
