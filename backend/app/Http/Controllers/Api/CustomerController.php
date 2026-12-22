<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreCustomerRequest;
use App\Models\Customer;
use App\Services\AuditLogService;
use App\Support\DecimalCalculator;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class CustomerController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService
    ) {}

    public function index(): JsonResponse
    {
        $customers = Customer::query()->orderBy('name')->get();

        return response()->json([
            'customers' => $customers,
        ]);
    }

    public function store(StoreCustomerRequest $request): JsonResponse
    {
        $authenticatedUser = $request->user();
        $validatedInput = $request->validated();

        $customer = DB::transaction(function () use ($authenticatedUser, $validatedInput): Customer {
            $openingBalance = DecimalCalculator::format($validatedInput['opening_balance'] ?? '0.00');

            $customer = Customer::query()->create([
                ...$validatedInput,
                'company_id' => $authenticatedUser->company_id,
                'opening_balance' => $openingBalance,
                'current_balance' => $openingBalance,
            ]);

            $this->auditLogService->record(
                action: 'customer.created',
                auditable: $customer,
                newValues: $customer->only(['name', 'phone', 'gstin', 'state_code']),
                companyId: $authenticatedUser->company_id,
                userId: $authenticatedUser->id
            );

            return $customer;
        });

        return response()->json([
            'message' => 'Customer created successfully.',
            'customer' => $customer,
        ], 201);
    }
}
