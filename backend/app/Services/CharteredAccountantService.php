<?php

namespace App\Services;

use App\Enums\LedgerEntryType;
use App\Models\BankReconciliation;
use App\Models\Company;
use App\Models\Customer;
use App\Models\JournalVoucher;
use App\Models\Ledger;
use App\Support\DecimalCalculator;
use Illuminate\Support\Facades\DB;

class CharteredAccountantService
{
    public function __construct(
        private readonly AuditLogService $auditLogService
    ) {}

    public function createJournalVoucher(int $companyId, int $createdByUserId, array $payload): JournalVoucher
    {
        return DB::transaction(function () use ($companyId, $createdByUserId, $payload): JournalVoucher {
            $amount = DecimalCalculator::format($payload['amount']);
            $voucherNumber = ! empty($payload['voucher_number'])
                ? $payload['voucher_number']
                : $this->generateNextVoucherNumber($companyId, (string) $payload['voucher_date']);

            $journalVoucher = JournalVoucher::query()->create([
                'company_id' => $companyId,
                'created_by_user_id' => $createdByUserId,
                'customer_id' => $payload['customer_id'] ?? null,
                'voucher_number' => $voucherNumber,
                'voucher_date' => $payload['voucher_date'],
                'debit_account' => $payload['debit_account'],
                'credit_account' => $payload['credit_account'],
                'amount' => $amount,
                'narration' => $payload['narration'] ?? null,
            ]);

            if (! empty($payload['customer_id'])) {
                $this->applyCustomerAdjustmentLedger(
                    customerId: (int) $payload['customer_id'],
                    journalVoucher: $journalVoucher,
                    createdByUserId: $createdByUserId,
                    entryType: $payload['customer_entry_type'] ?? LedgerEntryType::Credit->value
                );
            }

            $this->auditLogService->record(
                action: 'journal_voucher.created',
                auditable: $journalVoucher,
                newValues: [
                    'voucher_number' => $journalVoucher->voucher_number,
                    'debit_account' => $journalVoucher->debit_account,
                    'credit_account' => $journalVoucher->credit_account,
                    'amount' => $journalVoucher->amount,
                ],
                companyId: $companyId,
                userId: $createdByUserId
            );

            return $journalVoucher;
        });
    }

    public function createBankReconciliation(int $companyId, int $createdByUserId, array $payload): BankReconciliation
    {
        return DB::transaction(function () use ($companyId, $createdByUserId, $payload): BankReconciliation {
            $company = Company::query()->lockForUpdate()->findOrFail($companyId);
            $amount = DecimalCalculator::format($payload['amount']);
            $entryType = $payload['entry_type'];
            $status = $payload['status'] ?? 'matched';

            $currentBookBalance = DecimalCalculator::format((string) ($company->bank_balance ?? '0.00'));

            if ($status === 'adjusted') {
                $updatedBookBalance = $entryType === 'credit'
                    ? DecimalCalculator::add($currentBookBalance, $amount)
                    : DecimalCalculator::subtract($currentBookBalance, $amount);

                $company->bank_balance = $updatedBookBalance;
                $company->save();
            } else {
                $updatedBookBalance = $currentBookBalance;
            }

            $reconciliation = BankReconciliation::query()->create([
                'company_id' => $companyId,
                'created_by_user_id' => $createdByUserId,
                'bank_account_name' => $payload['bank_account_name'],
                'statement_date' => $payload['statement_date'],
                'reference_number' => $payload['reference_number'] ?? null,
                'entry_type' => $entryType,
                'amount' => $amount,
                'book_balance' => DecimalCalculator::format($payload['book_balance'] ?? $updatedBookBalance),
                'bank_balance' => DecimalCalculator::format($payload['bank_balance'] ?? $updatedBookBalance),
                'status' => $status,
                'remarks' => $payload['remarks'] ?? null,
            ]);

            $this->auditLogService->record(
                action: 'bank_reconciliation.created',
                auditable: $reconciliation,
                newValues: [
                    'bank_account_name' => $reconciliation->bank_account_name,
                    'entry_type' => $reconciliation->entry_type,
                    'amount' => $reconciliation->amount,
                    'status' => $reconciliation->status,
                ],
                companyId: $companyId,
                userId: $createdByUserId
            );

            return $reconciliation;
        });
    }

    private function generateNextVoucherNumber(int $companyId, string $voucherDate): string
    {
        $existingCount = JournalVoucher::query()->where('company_id', $companyId)->lockForUpdate()->count();
        $yearSegment = date('Y', strtotime($voucherDate));

        return sprintf('JV-%s-%04d', $yearSegment, $existingCount + 1);
    }

    private function applyCustomerAdjustmentLedger(
        int $customerId,
        JournalVoucher $journalVoucher,
        int $createdByUserId,
        string $entryType
    ): void {
        $customer = Customer::query()->lockForUpdate()->findOrFail($customerId);
        $amount = (string) $journalVoucher->amount;

        $updatedBalance = $entryType === LedgerEntryType::Debit->value
            ? DecimalCalculator::add((string) $customer->current_balance, $amount)
            : DecimalCalculator::subtract((string) $customer->current_balance, $amount);

        Ledger::query()->create([
            'company_id' => $journalVoucher->company_id,
            'customer_id' => $customer->id,
            'created_by_user_id' => $createdByUserId,
            'entry_type' => $entryType,
            'amount' => $amount,
            'balance_after' => $updatedBalance,
            'reference_type' => 'journal_voucher',
            'reference_number' => $journalVoucher->voucher_number,
            'entry_date' => $journalVoucher->voucher_date,
            'description' => $journalVoucher->narration ?? "CA adjustment {$journalVoucher->voucher_number}",
        ]);

        $customer->current_balance = $updatedBalance;
        $customer->save();
    }
}
