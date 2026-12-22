<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CreateStaffRequest;
use App\Http\Requests\ToggleStaffStatusRequest;
use App\Models\User;
use App\Services\StaffService;
use Illuminate\Http\JsonResponse;

class StaffController extends Controller
{
    public function __construct(
        private readonly StaffService $staffService
    ) {}

    public function index(): JsonResponse
    {
        $staffMembers = User::query()
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'staff' => $staffMembers,
        ]);
    }

    public function create(CreateStaffRequest $request): JsonResponse
    {
        $staffUser = $this->staffService->createStaff(
            adminUser: $request->user(),
            payload: $request->validated()
        );

        return response()->json([
            'message' => 'Staff member created successfully.',
            'staff' => $staffUser,
        ], 201);
    }

    public function toggleStatus(ToggleStaffStatusRequest $request, int $id): JsonResponse
    {
        $validatedInput = $request->validated();
        $targetStatus = array_key_exists('is_active', $validatedInput)
            ? (bool) $validatedInput['is_active']
            : null;

        $staffUser = $this->staffService->toggleStaffStatus(
            adminUser: $request->user(),
            staffUserId: $id,
            targetStatus: $targetStatus
        );

        return response()->json([
            'message' => 'Staff status updated successfully.',
            'staff' => $staffUser,
        ]);
    }
}
