<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\SyncBillsRequest;
use App\Http\Requests\SyncMastersRequest;
use App\Services\OfflineSyncService;
use Illuminate\Http\JsonResponse;

class SyncController extends Controller
{
    public function __construct(
        private readonly OfflineSyncService $offlineSyncService
    ) {}

    public function syncBills(SyncBillsRequest $request): JsonResponse
    {
        $authenticatedUser = $request->user();

        $results = $this->offlineSyncService->syncBills(
            companyId: $authenticatedUser->company_id,
            createdByUserId: $authenticatedUser->id,
            billsPayload: $request->validated('bills')
        );

        return response()->json([
            'results' => $results,
        ]);
    }

    public function syncMasters(SyncMastersRequest $request): JsonResponse
    {
        $authenticatedUser = $request->user();
        $lastSyncedAt = $request->validated('last_synced_at');
        $includeCostPrice = $authenticatedUser->hasPermission('products.cost_view')
            || $authenticatedUser->hasPermission('products.manage');

        return response()->json(
            $this->offlineSyncService->fetchUpdatedMasters($lastSyncedAt, $includeCostPrice)
        );
    }
}
