<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class OfflineSyncTest extends TestCase
{
    use RefreshDatabase;

    public function test_offline_sync_bills_assigns_sequential_numbers_and_prevents_duplicates_via_client_uuid(): void
    {
        $company = Company::factory()->create([
            'state_code' => '27',
            'invoice_prefix' => 'INV',
            'next_invoice_sequence' => 1,
        ]);
        $staffUser = User::factory()->create([
            'company_id' => $company->id,
            'role' => UserRole::Staff,
        ]);
        $customer = Customer::factory()->create(['company_id' => $company->id, 'state_code' => '27']);
        $product = Product::factory()->create([
            'company_id' => $company->id,
            'selling_price' => 100.00,
            'stock_quantity' => 10.00,
            'gst_percent' => 18.00,
        ]);

        $token = $staffUser->createToken('mobile-pos')->plainTextToken;
        $firstClientUuid = (string) Str::uuid();
        $secondClientUuid = (string) Str::uuid();

        $syncResponse = $this->withToken($token)->postJson('/api/sync/bills', [
            'bills' => [
                [
                    'client_uuid' => $firstClientUuid,
                    'customer_id' => $customer->id,
                    'invoice_date' => '2026-12-21',
                    'items' => [['product_id' => $product->id, 'quantity' => 2]],
                ],
                [
                    'client_uuid' => $secondClientUuid,
                    'customer_id' => $customer->id,
                    'invoice_date' => '2026-12-21',
                    'items' => [['product_id' => $product->id, 'quantity' => 1]],
                ],
            ],
        ]);

        $syncResponse
            ->assertOk()
            ->assertJsonPath('results.0.status', 'success')
            ->assertJsonPath('results.0.client_uuid', $firstClientUuid)
            ->assertJsonPath('results.0.server_invoice_number', 'INV-2026-0001')
            ->assertJsonPath('results.1.status', 'success')
            ->assertJsonPath('results.1.client_uuid', $secondClientUuid)
            ->assertJsonPath('results.1.server_invoice_number', 'INV-2026-0002');

        $this->assertEquals('7.00', $product->fresh()->stock_quantity);

        // Re-sending the same client_uuid must be idempotent without re-deducting stock.
        $retryResponse = $this->withToken($token)->postJson('/api/sync/bills', [
            'bills' => [
                [
                    'client_uuid' => $firstClientUuid,
                    'customer_id' => $customer->id,
                    'invoice_date' => '2026-12-21',
                    'items' => [['product_id' => $product->id, 'quantity' => 2]],
                ],
            ],
        ]);

        $retryResponse
            ->assertOk()
            ->assertJsonPath('results.0.status', 'success')
            ->assertJsonPath('results.0.client_uuid', $firstClientUuid)
            ->assertJsonPath('results.0.server_invoice_number', 'INV-2026-0001')
            ->assertJsonPath('results.0.duplicate', true);

        $this->assertSame(2, Invoice::withoutGlobalScopes()->count());
        $this->assertEquals('7.00', $product->fresh()->stock_quantity);
    }

    public function test_delta_sync_masters_returns_only_updated_products_and_customers(): void
    {
        $company = Company::factory()->create();
        $staffUser = User::factory()->create([
            'company_id' => $company->id,
            'role' => UserRole::Staff,
        ]);

        $oldTime = now()->subHours(5);
        $cutoffTime = now()->subHours(2);
        $recentTime = now()->subMinutes(10);

        $oldProduct = Product::factory()->create(['company_id' => $company->id, 'name' => 'Old Product']);
        Product::query()->withoutGlobalScopes()->where('id', $oldProduct->id)->update(['updated_at' => $oldTime]);

        $newProduct = Product::factory()->create(['company_id' => $company->id, 'name' => 'Updated Product']);
        Product::query()->withoutGlobalScopes()->where('id', $newProduct->id)->update(['updated_at' => $recentTime]);

        $oldCustomer = Customer::factory()->create(['company_id' => $company->id, 'name' => 'Old Customer']);
        Customer::query()->withoutGlobalScopes()->where('id', $oldCustomer->id)->update(['updated_at' => $oldTime]);

        $newCustomer = Customer::factory()->create(['company_id' => $company->id, 'name' => 'Updated Customer']);
        Customer::query()->withoutGlobalScopes()->where('id', $newCustomer->id)->update(['updated_at' => $recentTime]);

        $token = $staffUser->createToken('mobile-pos')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/sync/masters?last_synced_at='.urlencode($cutoffTime->toIso8601String()))
            ->assertOk()
            ->assertJsonCount(1, 'products')
            ->assertJsonPath('products.0.id', $newProduct->id)
            ->assertJsonCount(1, 'customers')
            ->assertJsonPath('customers.0.id', $newCustomer->id);
    }
}
