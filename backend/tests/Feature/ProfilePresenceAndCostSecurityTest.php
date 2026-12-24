<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Company;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProfilePresenceAndCostSecurityTest extends TestCase
{
    use RefreshDatabase;

    public function test_manufacturing_date_must_not_be_after_expiry_date(): void
    {
        $company = Company::factory()->create();
        $adminUser = User::factory()->admin()->create(['company_id' => $company->id]);
        $token = $adminUser->createToken('admin')->plainTextToken;

        $this->withToken($token)->postJson('/api/products', [
            'name' => 'Invalid Dates Product',
            'manufacturing_date' => '2027-05-01',
            'expiry_date' => '2027-01-01',
            'purchase_price' => 50,
            'selling_price' => 80,
            'stock_quantity' => 10,
            'gst_percent' => 12,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['expiry_date']);

        $this->withToken($token)->postJson('/api/products', [
            'name' => 'Valid Dates Product',
            'manufacturing_date' => '2026-06-01',
            'expiry_date' => '2027-06-01',
            'purchase_price' => 50,
            'selling_price' => 80,
            'stock_quantity' => 10,
            'gst_percent' => 12,
        ])->assertCreated();
    }

    public function test_purchase_price_is_hidden_from_staff_without_cost_permission(): void
    {
        $company = Company::factory()->create();
        $staffUser = User::factory()->create([
            'company_id' => $company->id,
            'role' => UserRole::Staff,
            'permissions' => ['products.view'],
        ]);
        Product::factory()->create([
            'company_id' => $company->id,
            'purchase_price' => 45.00,
            'selling_price' => 90.00,
        ]);

        $token = $staffUser->createToken('staff')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/products')
            ->assertOk()
            ->assertJsonMissingPath('products.0.purchase_price');

        $this->withToken($token)
            ->getJson('/api/sync/masters')
            ->assertOk()
            ->assertJsonMissingPath('products.0.purchase_price');
    }

    public function test_user_can_update_own_profile_and_presence_without_escalating_role(): void
    {
        $company = Company::factory()->create();
        $staffUser = User::factory()->create([
            'company_id' => $company->id,
            'role' => UserRole::Staff,
            'permissions' => ['billing.create'],
            'password' => 'OldPass@123',
        ]);

        $token = $staffUser->createToken('staff')->plainTextToken;

        $this->withToken($token)->putJson('/api/profile', [
            'name' => 'Updated Staff Name',
            'phone' => '9988776655',
            'role' => 'admin',
            'permissions' => ['*'],
            'current_password' => 'OldPass@123',
            'new_password' => 'NewPass@123',
        ])
            ->assertOk()
            ->assertJsonPath('user.name', 'Updated Staff Name')
            ->assertJsonPath('user.phone', '9988776655')
            ->assertJsonPath('user.role', 'staff')
            ->assertJsonPath('user.permissions', ['billing.create']);

        $this->withToken($token)->patchJson('/api/profile/presence', [
            'is_online' => true,
        ])
            ->assertOk()
            ->assertJsonPath('user.is_online', true);

        $this->assertNotNull($staffUser->fresh()->last_seen_at);
    }

    public function test_admin_can_change_login_email_and_password_only_with_current_password(): void
    {
        $company = Company::factory()->create();
        $otherUser = User::factory()->create([
            'company_id' => $company->id,
            'email' => 'taken@khatasetu.local',
        ]);
        $adminUser = User::factory()->admin()->create([
            'company_id' => $company->id,
            'email' => 'old-admin@khatasetu.local',
            'password' => 'OldAdmin@123',
        ]);
        $token = $adminUser->createToken('admin')->plainTextToken;

        $this->withToken($token)->putJson('/api/profile', [
            'email' => 'new-admin@khatasetu.local',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['current_password']);

        $this->withToken($token)->putJson('/api/profile', [
            'email' => $otherUser->email,
            'current_password' => 'OldAdmin@123',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);

        $this->withToken($token)->putJson('/api/profile', [
            'email' => 'New-Admin@KhataSetu.local',
            'current_password' => 'OldAdmin@123',
            'new_password' => 'NewAdmin@456',
        ])
            ->assertOk()
            ->assertJsonPath('user.email', 'new-admin@khatasetu.local');

        $this->postJson('/api/login', [
            'email' => 'new-admin@khatasetu.local',
            'password' => 'NewAdmin@456',
        ])->assertOk();
    }
}
