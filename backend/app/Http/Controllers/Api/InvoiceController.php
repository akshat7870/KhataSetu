<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreInvoiceRequest;
use App\Http\Requests\UpdateInvoiceRequest;
use App\Models\Invoice;
use App\Services\InvoiceService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class InvoiceController extends Controller
{
    public function __construct(
        private readonly InvoiceService $invoiceService
    ) {}

    public function index(): JsonResponse
    {
        $invoices = Invoice::query()
            ->with(['customer', 'items'])
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'invoices' => $invoices,
        ]);
    }

    public function store(StoreInvoiceRequest $request): JsonResponse
    {
        $authenticatedUser = $request->user();

        $invoice = $this->invoiceService->createInvoice(
            companyId: $authenticatedUser->company_id,
            createdByUserId: $authenticatedUser->id,
            payload: $request->validated()
        );

        return response()->json([
            'message' => 'Invoice created successfully.',
            'invoice' => $invoice,
        ], 201);
    }

    public function show(int $id): JsonResponse
    {
        $invoice = Invoice::query()
            ->with(['company', 'customer', 'items', 'ledgers'])
            ->findOrFail($id);

        return response()->json([
            'invoice' => $invoice,
        ]);
    }

    public function update(UpdateInvoiceRequest $request, int $id): JsonResponse
    {
        $authenticatedUser = $request->user();

        $invoice = $this->invoiceService->updateInvoice(
            companyId: $authenticatedUser->company_id,
            updatedByUserId: $authenticatedUser->id,
            invoiceId: $id,
            payload: $request->validated()
        );

        return response()->json([
            'message' => 'Invoice updated successfully.',
            'invoice' => $invoice,
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $authenticatedUser = $request->user();

        $this->invoiceService->deleteInvoice(
            companyId: $authenticatedUser->company_id,
            deletedByUserId: $authenticatedUser->id,
            invoiceId: $id
        );

        return response()->json([
            'message' => 'Invoice deleted successfully.',
        ]);
    }

    public function downloadPdf(int $id): Response
    {
        $invoice = Invoice::query()
            ->with(['company', 'customer', 'items'])
            ->findOrFail($id);

        $pdfDocument = Pdf::loadView('invoices.pdf', [
            'invoice' => $invoice,
        ]);

        $safeFilename = preg_replace('/[^A-Za-z0-9\-_]/', '_', $invoice->invoice_number);

        return $pdfDocument->download("invoice-{$safeFilename}.pdf");
    }
}
