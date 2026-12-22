<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthAndStaffTest extends TestCase
{
    use RefreshDatabase;

    public function test_active_user_can_login_and_logout_with_sanctum(): void
    {
        $company = Company::factory()->create(['is_active' => true]);
        $adminUser = User::factory()->admin()->create([
            'company_id' => $company->id,
            'email' => 'admin@acme.test',
            'password' => 'Secret@123',
        ]);

        $loginResponse = $this->postJson('/api/login', [
            'email' => 'admin@acme.test',
            'password' => 'Secret@123',
            'device_name' => 'web-admin',
        ]);

        $loginResponse
            ->assertOk()
            ->assertJsonStructure([
                'message',
                'token',
                'token_type',
                'user' => ['id', 'company_id', 'name', 'email', 'role', 'permissions', 'is_active', 'company'],
            ]);

        $bearerToken = $loginResponse->json('token');

        $this->assertDatabaseHas('audit_logs', [
            'company_id' => $company->id,
            'user_id' => $adminUser->id,
            'action' => 'auth.login',
        ]);

        $this->withToken($bearerToken)
            ->getJson('/api/me')
            ->assertOk()
            ->assertJsonPath('user.email', 'admin@acme.test');

        $this->withToken($bearerToken)
            ->postJson('/api/logout')
            ->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertTrue(
            AuditLog::query()->where('action', 'auth.logout')->where('user_id', $adminUser->id)->exists()
        );
    }

    public function test_inactive_user_cannot_login(): void
    {
        $company = Company::factory()->create(['is_active' => true]);
        User::factory()->create([
            'company_id' => $company->id,
            'email' => 'disabled@acme.test',
            'password' => 'Secret@123',
            'is_active' => false,
        ]);

        $this->postJson('/api/login', [
            'email' => 'disabled@acme.test',
            'password' => 'Secret@123',
        ])->assertForbidden();
    }

    public function test_user_of_inactive_company_cannot_login_or_access_api(): void
    {
        $company = Company::factory()->create(['is_active' => false]);
        $user = User::factory()->admin()->create([
            'company_id' => $company->id,
            'email' => 'owner@inactive.test',
            'password' => 'Secret@123',
            'is_active' => true,
        ]);

        $this->postJson('/api/login', [
            'email' => 'owner@inactive.test',
            'password' => 'Secret@123',
        ])->assertForbidden();

        $token = $user->createToken('test')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/me')
            ->assertForbidden();
    }

    public function test_non_admin_user_cannot_create_or_toggle_staff(): void
    {
        $company = Company::factory()->create(['is_active' => true]);
        $staffUser = User::factory()->create([
            'company_id' => $company->id,
            'role' => UserRole::Staff,
            'is_active' => true,
        ]);
        $otherStaff = User::factory()->create([
            'company_id' => $company->id,
            'role' => UserRole::CharteredAccountant,
            'is_active' => true,
        ]);

        $staffToken = $staffUser->createToken('mobile-pos')->plainTextToken;

        $this->withToken($staffToken)->postJson('/api/staff/create', [
            'name' => 'Unauthorized',
            'email' => 'unauth@acme.test',
            'password' => 'StrongPass@123',
            'role' => 'staff',
        ])->assertForbidden();

        $this->withToken($staffToken)
            ->patchJson("/api/staff/{$otherStaff->id}/toggle-status")
            ->assertForbidden();
    }

    public function test_admin_can_create_staff_and_toggle_status_and_revoke_tokens(): void
    {
        $company = Company::factory()->create(['is_active' => true]);
        $adminUser = User::factory()->admin()->create([
            'company_id' => $company->id,
        ]);

        $adminToken = $adminUser->createToken('admin-session')->plainTextToken;

        $createResponse = $this->withToken($adminToken)->postJson('/api/staff/create', [
            'name' => 'Rohan Accountant',
            'email' => 'rohan.ca@acme.test',
            'phone' => '9876543210',
            'password' => 'StrongPass@123',
            'role' => UserRole::CharteredAccountant->value,
            'permissions' => ['gst.export', 'ledger.view'],
            'is_active' => true,
        ]);

        $createResponse
            ->assertCreated()
            ->assertJsonPath('staff.company_id', $company->id)
            ->assertJsonPath('staff.role', 'ca')
            ->assertJsonPath('staff.permissions', ['gst.export', 'ledger.view'])
            ->assertJsonPath('staff.is_active', true);

        $staffUserId = $createResponse->json('staff.id');
        $staffUser = User::query()->findOrFail($staffUserId);
        $staffUser->createToken('mobile-pos');

        // Admin deactivates staff member, which revokes their Sanctum tokens.
        $this->withToken($adminToken)
            ->patchJson("/api/staff/{$staffUserId}/toggle-status")
            ->assertOk()
            ->assertJsonPath('staff.is_active', false);

        $this->assertDatabaseMissing('personal_access_tokens', [
            'tokenable_id' => $staffUserId,
        ]);

        // Admin cannot deactivate themselves.
        $this->withToken($adminToken)
            ->patchJson("/api/staff/{$adminUser->id}/toggle-status")
            ->assertUnprocessable();
    }
}
