<?php

namespace App\Services;

use App\Enums\InvoiceStatus;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Ledger;
use App\Models\Product;
use App\Models\Purchase;
use App\Support\DecimalCalculator;

class AccountingReportService
{
    /**
     * @return array<string, mixed>
     */
    public function salesReport(?string $fromDate = null, ?string $toDate = null): array
    {
        $query = Invoice::query()
            ->with('customer:id,name,gstin,state_code')
            ->where('status', '!=', InvoiceStatus::Cancelled->value)
            ->orderBy('invoice_date');

        $this->applyDateRange($query, 'invoice_date', $fromDate, $toDate);
        $invoices = $query->get();

        $taxableTotal = '0.00';
        $cgstTotal = '0.00';
        $sgstTotal = '0.00';
        $igstTotal = '0.00';
        $grandTotal = '0.00';

        $rows = $invoices->map(function (Invoice $invoice) use (
            &$taxableTotal,
            &$cgstTotal,
            &$sgstTotal,
            &$igstTotal,
            &$grandTotal
        ): array {
            $taxableTotal = DecimalCalculator::add($taxableTotal, (string) $invoice->taxable_amount);
            $cgstTotal = DecimalCalculator::add($cgstTotal, (string) $invoice->cgst_amount);
            $sgstTotal = DecimalCalculator::add($sgstTotal, (string) $invoice->sgst_amount);
            $igstTotal = DecimalCalculator::add($igstTotal, (string) $invoice->igst_amount);
            $grandTotal = DecimalCalculator::add($grandTotal, (string) $invoice->total_amount);

            return [
                'invoice_number' => $invoice->invoice_number,
                'invoice_date' => optional($invoice->invoice_date)->toDateString(),
                'customer_name' => $invoice->customer?->name,
                'customer_gstin' => $invoice->customer?->gstin,
                'taxable_amount' => DecimalCalculator::format((string) $invoice->taxable_amount),
                'cgst_amount' => DecimalCalculator::format((string) $invoice->cgst_amount),
                'sgst_amount' => DecimalCalculator::format((string) $invoice->sgst_amount),
                'igst_amount' => DecimalCalculator::format((string) $invoice->igst_amount),
                'total_amount' => DecimalCalculator::format((string) $invoice->total_amount),
                'status' => $invoice->status->value,
            ];
        })->all();

        return [
            'rows' => $rows,
            'summary' => [
                'count' => count($rows),
                'taxable_amount' => $taxableTotal,
                'cgst_amount' => $cgstTotal,
                'sgst_amount' => $sgstTotal,
                'igst_amount' => $igstTotal,
                'total_amount' => $grandTotal,
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function purchasesReport(?string $fromDate = null, ?string $toDate = null): array
    {
        $query = Purchase::query()->orderBy('bill_date');
        $this->applyDateRange($query, 'bill_date', $fromDate, $toDate);
        $purchases = $query->get();

        $taxableTotal = '0.00';
        $cgstTotal = '0.00';
        $sgstTotal = '0.00';
        $igstTotal = '0.00';
        $grandTotal = '0.00';

        $rows = $purchases->map(function (Purchase $purchase) use (
            &$taxableTotal,
            &$cgstTotal,
            &$sgstTotal,
            &$igstTotal,
            &$grandTotal
        ): array {
            $taxableTotal = DecimalCalculator::add($taxableTotal, (string) $purchase->taxable_amount);
            $cgstTotal = DecimalCalculator::add($cgstTotal, (string) $purchase->cgst_amount);
            $sgstTotal = DecimalCalculator::add($sgstTotal, (string) $purchase->sgst_amount);
            $igstTotal = DecimalCalculator::add($igstTotal, (string) $purchase->igst_amount);
            $grandTotal = DecimalCalculator::add($grandTotal, (string) $purchase->total_amount);

            return [
                'bill_number' => $purchase->bill_number,
                'bill_date' => optional($purchase->bill_date)->toDateString(),
                'supplier_name' => $purchase->supplier_name,
                'supplier_gstin' => $purchase->supplier_gstin,
                'taxable_amount' => DecimalCalculator::format((string) $purchase->taxable_amount),
                'cgst_amount' => DecimalCalculator::format((string) $purchase->cgst_amount),
                'sgst_amount' => DecimalCalculator::format((string) $purchase->sgst_amount),
                'igst_amount' => DecimalCalculator::format((string) $purchase->igst_amount),
                'total_amount' => DecimalCalculator::format((string) $purchase->total_amount),
                'itc_eligible' => $purchase->itc_eligible,
            ];
        })->all();

        return [
            'rows' => $rows,
            'summary' => [
                'count' => count($rows),
                'taxable_amount' => $taxableTotal,
                'cgst_amount' => $cgstTotal,
                'sgst_amount' => $sgstTotal,
                'igst_amount' => $igstTotal,
                'total_amount' => $grandTotal,
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function ledgersReport(?int $customerId = null, ?string $fromDate = null, ?string $toDate = null): array
    {
        $query = Ledger::query()
            ->with('customer:id,name,phone')
            ->orderBy('entry_date')
            ->orderBy('id');

        if ($customerId !== null) {
            $query->where('customer_id', $customerId);
        }

        $this->applyDateRange($query, 'entry_date', $fromDate, $toDate);
        $entries = $query->get();

        $totalDebit = '0.00';
        $totalCredit = '0.00';

        $rows = $entries->map(function (Ledger $ledgerEntry) use (&$totalDebit, &$totalCredit): array {
            $entryType = $ledgerEntry->entry_type->value;

            if ($entryType === 'debit') {
                $totalDebit = DecimalCalculator::add($totalDebit, (string) $ledgerEntry->amount);
            } else {
                $totalCredit = DecimalCalculator::add($totalCredit, (string) $ledgerEntry->amount);
            }

            return [
                'entry_date' => optional($ledgerEntry->entry_date)->toDateString(),
                'customer_name' => $ledgerEntry->customer?->name,
                'entry_type' => $entryType,
                'amount' => DecimalCalculator::format((string) $ledgerEntry->amount),
                'balance_after' => DecimalCalculator::format((string) $ledgerEntry->balance_after),
                'reference_type' => $ledgerEntry->reference_type,
                'reference_number' => $ledgerEntry->reference_number,
                'description' => $ledgerEntry->description,
            ];
        })->all();

        return [
            'rows' => $rows,
            'summary' => [
                'total_debit' => $totalDebit,
                'total_credit' => $totalCredit,
                'net_balance' => DecimalCalculator::subtract($totalDebit, $totalCredit),
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function profitAndLossReport(?string $fromDate = null, ?string $toDate = null): array
    {
        $salesSummary = $this->salesReport($fromDate, $toDate)['summary'];
        $purchasesSummary = $this->purchasesReport($fromDate, $toDate)['summary'];

        $netProfit = DecimalCalculator::subtract(
            $salesSummary['taxable_amount'],
            $purchasesSummary['taxable_amount']
        );

        return [
            'period' => ['from_date' => $fromDate, 'to_date' => $toDate],
            'income' => [
                'sales_revenue' => $salesSummary['taxable_amount'],
            ],
            'expenses' => [
                'purchases_cost' => $purchasesSummary['taxable_amount'],
            ],
            'net_profit' => $netProfit,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function balanceSheetReport(Company $company): array
    {
        $accountsReceivable = '0.00';
        $customerAdvances = '0.00';

        foreach (Customer::query()->get(['current_balance']) as $customer) {
            $balance = DecimalCalculator::format((string) $customer->current_balance);

            if (DecimalCalculator::compare($balance, '0.00') >= 0) {
                $accountsReceivable = DecimalCalculator::add($accountsReceivable, $balance);
            } else {
                $customerAdvances = DecimalCalculator::add(
                    $customerAdvances,
                    ltrim($balance, '-')
                );
            }
        }

        $inventoryValuation = '0.00';

        foreach (Product::query()->get(['stock_quantity', 'purchase_price']) as $product) {
            $stockValue = DecimalCalculator::multiply(
                (string) $product->stock_quantity,
                (string) $product->purchase_price
            );
            $inventoryValuation = DecimalCalculator::add($inventoryValuation, $stockValue);
        }

        $gstr3b = $this->gstr3bReport();
        $gstPayable = $gstr3b['net_tax_payable']['total_tax'];

        $cashBalance = DecimalCalculator::format((string) ($company->cash_balance ?? '0.00'));
        $bankBalance = DecimalCalculator::format((string) ($company->bank_balance ?? '0.00'));

        $totalAssets = DecimalCalculator::add(
            DecimalCalculator::add($cashBalance, $bankBalance),
            DecimalCalculator::add($accountsReceivable, $inventoryValuation)
        );
        $totalLiabilities = DecimalCalculator::add($customerAdvances, $gstPayable);
        $equity = DecimalCalculator::subtract($totalAssets, $totalLiabilities);

        return [
            'assets' => [
                'cash_balance' => $cashBalance,
                'bank_balance' => $bankBalance,
                'accounts_receivable' => $accountsReceivable,
                'inventory_valuation' => $inventoryValuation,
                'total_assets' => $totalAssets,
            ],
            'liabilities' => [
                'customer_advances' => $customerAdvances,
                'net_gst_payable' => $gstPayable,
                'total_liabilities' => $totalLiabilities,
            ],
            'equity' => [
                'retained_earnings' => $equity,
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function gstr1Report(?string $fromDate = null, ?string $toDate = null): array
    {
        $sales = $this->salesReport($fromDate, $toDate);
        $b2bInvoices = [];
        $b2cInvoices = [];

        foreach ($sales['rows'] as $row) {
            if (! empty($row['customer_gstin'])) {
                $b2bInvoices[] = $row;
            } else {
                $b2cInvoices[] = $row;
            }
        }

        return [
            'return_type' => 'GSTR-1',
            'b2b' => $b2bInvoices,
            'b2c' => $b2cInvoices,
            'summary' => $sales['summary'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function gstr2bReport(?string $fromDate = null, ?string $toDate = null): array
    {
        $query = Purchase::query()
            ->where('itc_eligible', true)
            ->orderBy('bill_date');

        $this->applyDateRange($query, 'bill_date', $fromDate, $toDate);
        $purchases = $query->get();

        $taxableTotal = '0.00';
        $cgstTotal = '0.00';
        $sgstTotal = '0.00';
        $igstTotal = '0.00';

        $rows = $purchases->map(function (Purchase $purchase) use (
            &$taxableTotal,
            &$cgstTotal,
            &$sgstTotal,
            &$igstTotal
        ): array {
            $taxableTotal = DecimalCalculator::add($taxableTotal, (string) $purchase->taxable_amount);
            $cgstTotal = DecimalCalculator::add($cgstTotal, (string) $purchase->cgst_amount);
            $sgstTotal = DecimalCalculator::add($sgstTotal, (string) $purchase->sgst_amount);
            $igstTotal = DecimalCalculator::add($igstTotal, (string) $purchase->igst_amount);

            return [
                'bill_number' => $purchase->bill_number,
                'bill_date' => optional($purchase->bill_date)->toDateString(),
                'supplier_name' => $purchase->supplier_name,
                'supplier_gstin' => $purchase->supplier_gstin,
                'taxable_amount' => DecimalCalculator::format((string) $purchase->taxable_amount),
                'cgst_itc' => DecimalCalculator::format((string) $purchase->cgst_amount),
                'sgst_itc' => DecimalCalculator::format((string) $purchase->sgst_amount),
                'igst_itc' => DecimalCalculator::format((string) $purchase->igst_amount),
            ];
        })->all();

        return [
            'return_type' => 'GSTR-2B',
            'eligible_itc_invoices' => $rows,
            'summary' => [
                'count' => count($rows),
                'taxable_amount' => $taxableTotal,
                'cgst_itc' => $cgstTotal,
                'sgst_itc' => $sgstTotal,
                'igst_itc' => $igstTotal,
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function gstr3bReport(?string $fromDate = null, ?string $toDate = null): array
    {
        $gstr1Summary = $this->gstr1Report($fromDate, $toDate)['summary'];
        $gstr2bSummary = $this->gstr2bReport($fromDate, $toDate)['summary'];

        $netCgst = DecimalCalculator::subtract($gstr1Summary['cgst_amount'], $gstr2bSummary['cgst_itc']);
        $netSgst = DecimalCalculator::subtract($gstr1Summary['sgst_amount'], $gstr2bSummary['sgst_itc']);
        $netIgst = DecimalCalculator::subtract($gstr1Summary['igst_amount'], $gstr2bSummary['igst_itc']);

        $netTotalTax = DecimalCalculator::add($netCgst, DecimalCalculator::add($netSgst, $netIgst));

        return [
            'return_type' => 'GSTR-3B',
            'outward_tax_liability' => [
                'taxable_amount' => $gstr1Summary['taxable_amount'],
                'cgst' => $gstr1Summary['cgst_amount'],
                'sgst' => $gstr1Summary['sgst_amount'],
                'igst' => $gstr1Summary['igst_amount'],
            ],
            'eligible_input_tax_credit' => [
                'taxable_amount' => $gstr2bSummary['taxable_amount'],
                'cgst' => $gstr2bSummary['cgst_itc'],
                'sgst' => $gstr2bSummary['sgst_itc'],
                'igst' => $gstr2bSummary['igst_itc'],
            ],
            'net_tax_payable' => [
                'cgst' => $netCgst,
                'sgst' => $netSgst,
                'igst' => $netIgst,
                'total_tax' => $netTotalTax,
            ],
        ];
    }

    private function applyDateRange(mixed $query, string $column, ?string $fromDate, ?string $toDate): void
    {
        if ($fromDate !== null) {
            $query->whereDate($column, '>=', $fromDate);
        }

        if ($toDate !== null) {
            $query->whereDate($column, '<=', $toDate);
        }
    }
}
