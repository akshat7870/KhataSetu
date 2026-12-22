<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StaffService
{
    public function __construct(
        private readonly AuditLogService $auditLogService
    ) {}

    public function createStaff(User $adminUser, array $payload): User
    {
        return DB::transaction(function () use ($adminUser, $payload): User {
            $staffUser = User::query()->create([
                'company_id' => $adminUser->company_id,
                'name' => $payload['name'],
                'email' => $payload['email'],
                'phone' => $payload['phone'] ?? null,
                'role' => $payload['role'],
                'permissions' => $payload['permissions'] ?? [],
                'is_active' => $payload['is_active'] ?? true,
                'password' => $payload['password'],
            ]);

            $this->auditLogService->record(
                action: 'staff.created',
                auditable: $staffUser,
                newValues: [
                    'name' => $staffUser->name,
                    'email' => $staffUser->email,
                    'role' => $staffUser->role?->value ?? $staffUser->role,
                    'permissions' => $staffUser->permissions,
                    'is_active' => $staffUser->is_active,
                ],
                companyId: $adminUser->company_id,
                userId: $adminUser->id
            );

            return $staffUser;
        });
    }

    public function toggleStaffStatus(User $adminUser, int $staffUserId, ?bool $targetStatus = null): User
    {
        return DB::transaction(function () use ($adminUser, $staffUserId, $targetStatus): User {
            $staffUser = User::query()->lockForUpdate()->findOrFail($staffUserId);

            if ($staffUser->id === $adminUser->id) {
                throw ValidationException::withMessages([
                    'user_id' => ['You cannot change your own active status.'],
                ]);
            }

            $previousStatus = $staffUser->is_active;
            $nextStatus = $targetStatus ?? ! $previousStatus;

            $staffUser->is_active = $nextStatus;
            $staffUser->save();

            // Revoke all Sanctum tokens immediately when a staff account is deactivated.
            if (! $nextStatus) {
                $staffUser->tokens()->delete();
            }

            $this->auditLogService->record(
                action: 'staff.status_toggled',
                auditable: $staffUser,
                oldValues: ['is_active' => $previousStatus],
                newValues: ['is_active' => $nextStatus],
                companyId: $adminUser->company_id,
                userId: $adminUser->id
            );

            return $staffUser;
        });
    }
}
