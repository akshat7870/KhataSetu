<?php

namespace App\Http\Controllers\Api;

use App\Enums\InvoiceStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateCompanySettingsRequest;
use App\Models\Invoice;
use App\Models\Purchase;
use App\Services\AuditLogService;
use App\Support\DecimalCalculator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService
    ) {}

    public function financialSummary(Request $request): JsonResponse
    {
        $company = $request->user()->company;

        $totalSales = (string) (Invoice::query()
            ->where('status', '!=', InvoiceStatus::Cancelled->value)
            ->sum('taxable_amount') ?? '0.00');

        $totalPurchases = (string) (Purchase::query()->sum('taxable_amount') ?? '0.00');
        $totalProfit = DecimalCalculator::subtract($totalSales, $totalPurchases);

        return response()->json([
            'total_sales' => DecimalCalculator::format($totalSales),
            'total_purchases' => DecimalCalculator::format($totalPurchases),
            'total_profit' => $totalProfit,
            'bank_balance' => DecimalCalculator::format((string) ($company->bank_balance ?? '0.00')),
            'cash_balance' => DecimalCalculator::format((string) ($company->cash_balance ?? '0.00')),
        ]);
    }

    public function showSettings(Request $request): JsonResponse
    {
        return response()->json([
            'company' => $request->user()->company,
        ]);
    }

    public function updateSettings(UpdateCompanySettingsRequest $request): JsonResponse
    {
        $authenticatedUser = $request->user();
        $validatedInput = $request->validated();

        $updatedCompany = DB::transaction(function () use ($authenticatedUser, $validatedInput) {
            $company = $authenticatedUser->company;
            $previousValues = $company->only(array_keys($validatedInput));

            $company->fill($validatedInput);
            $company->save();

            $this->auditLogService->record(
                action: 'company.settings_updated',
                auditable: $company,
                oldValues: $previousValues,
                newValues: $company->only(array_keys($validatedInput)),
                companyId: $authenticatedUser->company_id,
                userId: $authenticatedUser->id
            );

            return $company;
        });

        return response()->json([
            'message' => 'Company settings updated successfully.',
            'company' => $updatedCompany,
        ]);
    }
}
