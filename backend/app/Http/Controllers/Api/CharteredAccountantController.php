<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreBankReconciliationRequest;
use App\Http\Requests\StoreJournalVoucherRequest;
use App\Models\AuditLog;
use App\Models\BankReconciliation;
use App\Models\JournalVoucher;
use App\Services\AccountingReportService;
use App\Services\CharteredAccountantService;
use App\Support\ExcelExportResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CharteredAccountantController extends Controller
{
    public function __construct(
        private readonly AccountingReportService $accountingReportService,
        private readonly CharteredAccountantService $charteredAccountantService
    ) {}

    public function salesReport(Request $request): JsonResponse|StreamedResponse
    {
        $report = $this->accountingReportService->salesReport(
            fromDate: $request->query('from_date'),
            toDate: $request->query('to_date')
        );

        if ($request->query('format') === 'excel') {
            return $this->exportRows(
                filename: 'sales-report.csv',
                headers: ['Invoice Number', 'Date', 'Customer', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Status'],
                rows: $report['rows']
            );
        }

        return response()->json($report);
    }

    public function purchasesReport(Request $request): JsonResponse|StreamedResponse
    {
        $report = $this->accountingReportService->purchasesReport(
            fromDate: $request->query('from_date'),
            toDate: $request->query('to_date')
        );

        if ($request->query('format') === 'excel') {
            return $this->exportRows(
                filename: 'purchases-report.csv',
                headers: ['Bill Number', 'Date', 'Supplier', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'ITC Eligible'],
                rows: array_map(static function (array $row): array {
                    $row['itc_eligible'] = $row['itc_eligible'] ? 'Yes' : 'No';

                    return $row;
                }, $report['rows'])
            );
        }

        return response()->json($report);
    }

    public function ledgersReport(Request $request): JsonResponse|StreamedResponse
    {
        $customerId = $request->query('customer_id') !== null ? (int) $request->query('customer_id') : null;

        $report = $this->accountingReportService->ledgersReport(
            customerId: $customerId,
            fromDate: $request->query('from_date'),
            toDate: $request->query('to_date')
        );

        if ($request->query('format') === 'excel') {
            return $this->exportRows(
                filename: 'ledgers-report.csv',
                headers: ['Date', 'Customer', 'Type', 'Amount', 'Balance After', 'Reference Type', 'Reference No', 'Description'],
                rows: $report['rows']
            );
        }

        return response()->json($report);
    }

    public function profitAndLossReport(Request $request): JsonResponse|StreamedResponse
    {
        $report = $this->accountingReportService->profitAndLossReport(
            fromDate: $request->query('from_date'),
            toDate: $request->query('to_date')
        );

        if ($request->query('format') === 'excel') {
            return ExcelExportResponse::download(
                filename: 'profit-and-loss.csv',
                headers: ['Line Item', 'Amount'],
                rows: [
                    ['Sales Revenue', $report['income']['sales_revenue']],
                    ['Purchases Cost', $report['expenses']['purchases_cost']],
                    ['Net Profit', $report['net_profit']],
                ]
            );
        }

        return response()->json($report);
    }

    public function balanceSheetReport(Request $request): JsonResponse|StreamedResponse
    {
        $report = $this->accountingReportService->balanceSheetReport($request->user()->company);

        if ($request->query('format') === 'excel') {
            return ExcelExportResponse::download(
                filename: 'balance-sheet.csv',
                headers: ['Category', 'Account', 'Amount'],
                rows: [
                    ['Asset', 'Cash Balance', $report['assets']['cash_balance']],
                    ['Asset', 'Bank Balance', $report['assets']['bank_balance']],
                    ['Asset', 'Accounts Receivable', $report['assets']['accounts_receivable']],
                    ['Asset', 'Inventory Valuation', $report['assets']['inventory_valuation']],
                    ['Liability', 'Customer Advances', $report['liabilities']['customer_advances']],
                    ['Liability', 'Net GST Payable', $report['liabilities']['net_gst_payable']],
                    ['Equity', 'Retained Earnings', $report['equity']['retained_earnings']],
                ]
            );
        }

        return response()->json($report);
    }

    public function gstr1Report(Request $request): JsonResponse|StreamedResponse
    {
        $report = $this->accountingReportService->gstr1Report(
            fromDate: $request->query('from_date'),
            toDate: $request->query('to_date')
        );

        if ($request->query('format') === 'excel') {
            $combinedRows = array_merge($report['b2b'], $report['b2c']);

            return $this->exportRows(
                filename: 'gstr-1-report.csv',
                headers: ['Invoice Number', 'Date', 'Customer', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Status'],
                rows: $combinedRows
            );
        }

        return response()->json($report);
    }

    public function gstr2bReport(Request $request): JsonResponse|StreamedResponse
    {
        $report = $this->accountingReportService->gstr2bReport(
            fromDate: $request->query('from_date'),
            toDate: $request->query('to_date')
        );

        if ($request->query('format') === 'excel') {
            return $this->exportRows(
                filename: 'gstr-2b-report.csv',
                headers: ['Bill Number', 'Date', 'Supplier', 'GSTIN', 'Taxable', 'CGST ITC', 'SGST ITC', 'IGST ITC'],
                rows: $report['eligible_itc_invoices']
            );
        }

        return response()->json($report);
    }

    public function gstr3bReport(Request $request): JsonResponse|StreamedResponse
    {
        $report = $this->accountingReportService->gstr3bReport(
            fromDate: $request->query('from_date'),
            toDate: $request->query('to_date')
        );

        if ($request->query('format') === 'excel') {
            return ExcelExportResponse::download(
                filename: 'gstr-3b-report.csv',
                headers: ['Section', 'CGST', 'SGST', 'IGST'],
                rows: [
                    ['Outward Tax Liability', $report['outward_tax_liability']['cgst'], $report['outward_tax_liability']['sgst'], $report['outward_tax_liability']['igst']],
                    ['Eligible ITC', $report['eligible_input_tax_credit']['cgst'], $report['eligible_input_tax_credit']['sgst'], $report['eligible_input_tax_credit']['igst']],
                    ['Net Tax Payable', $report['net_tax_payable']['cgst'], $report['net_tax_payable']['sgst'], $report['net_tax_payable']['igst']],
                ]
            );
        }

        return response()->json($report);
    }

    public function indexJournalVouchers(): JsonResponse
    {
        $vouchers = JournalVoucher::query()->orderByDesc('voucher_date')->orderByDesc('id')->get();

        return response()->json([
            'journal_vouchers' => $vouchers,
        ]);
    }

    public function storeJournalVoucher(StoreJournalVoucherRequest $request): JsonResponse
    {
        $authenticatedUser = $request->user();

        $journalVoucher = $this->charteredAccountantService->createJournalVoucher(
            companyId: $authenticatedUser->company_id,
            createdByUserId: $authenticatedUser->id,
            payload: $request->validated()
        );

        return response()->json([
            'message' => 'Journal voucher created successfully.',
            'journal_voucher' => $journalVoucher,
        ], 201);
    }

    public function indexBankReconciliations(): JsonResponse
    {
        $reconciliations = BankReconciliation::query()->orderByDesc('statement_date')->orderByDesc('id')->get();

        return response()->json([
            'bank_reconciliations' => $reconciliations,
        ]);
    }

    public function storeBankReconciliation(StoreBankReconciliationRequest $request): JsonResponse
    {
        $authenticatedUser = $request->user();

        $reconciliation = $this->charteredAccountantService->createBankReconciliation(
            companyId: $authenticatedUser->company_id,
            createdByUserId: $authenticatedUser->id,
            payload: $request->validated()
        );

        return response()->json([
            'message' => 'Bank reconciliation entry created successfully.',
            'bank_reconciliation' => $reconciliation,
        ], 201);
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $limit = min(max((int) $request->query('limit', 100), 1), 250);

        $auditLogs = AuditLog::query()
            ->with('user:id,name,email,role')
            ->orderByDesc('id')
            ->limit($limit)
            ->get();

        return response()->json([
            'audit_logs' => $auditLogs,
        ]);
    }

    /**
     * @param  list<string>  $headers
     * @param  list<array<string, mixed>>  $rows
     */
    private function exportRows(string $filename, array $headers, array $rows): StreamedResponse
    {
        $orderedRows = array_map(
            static fn (array $row): array => array_values($row),
            $rows
        );

        return ExcelExportResponse::download($filename, $headers, $orderedRows);
    }
}
