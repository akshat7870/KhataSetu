<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Product;
use App\Models\User;
use App\Support\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TenantIsolationTest extends TestCase
{
    use RefreshDatabase;

    public function test_users_cannot_access_other_company_staff_or_records(): void
    {
        $companyAlpha = Company::factory()->create(['name' => 'Alpha Enterprises']);
        $companyBeta = Company::factory()->create(['name' => 'Beta Distributors']);

        $alphaAdmin = User::factory()->admin()->create(['company_id' => $companyAlpha->id]);
        $betaAdmin = User::factory()->admin()->create(['company_id' => $companyBeta->id]);
        $betaStaff = User::factory()->create(['company_id' => $companyBeta->id]);

        $alphaProduct = Product::factory()->create(['company_id' => $companyAlpha->id, 'name' => 'Alpha Soap']);
        $betaProduct = Product::factory()->create(['company_id' => $companyBeta->id, 'name' => 'Beta Oil']);

        $betaCustomer = Customer::factory()->create(['company_id' => $companyBeta->id]);
        $betaInvoice = Invoice::query()->create([
            'company_id' => $companyBeta->id,
            'customer_id' => $betaCustomer->id,
            'created_by_user_id' => $betaAdmin->id,
            'invoice_number' => 'BETA-001',
            'invoice_date' => '2026-12-21',
            'total_amount' => 118.00,
        ]);

        $alphaToken = $alphaAdmin->createToken('alpha-token')->plainTextToken;

        // Alpha admin only sees Alpha staff in listing and cannot toggle Beta staff.
        $this->withToken($alphaToken)
            ->getJson('/api/staff')
            ->assertOk()
            ->assertJsonCount(1, 'staff')
            ->assertJsonPath('staff.0.id', $alphaAdmin->id);

        $this->withToken($alphaToken)
            ->patchJson("/api/staff/{$betaStaff->id}/toggle-status")
            ->assertNotFound();

        // Alpha admin cannot view Beta invoices.
        $this->withToken($alphaToken)
            ->getJson("/api/invoices/{$betaInvoice->id}")
            ->assertNotFound();

        // Direct Eloquent queries under TenantContext strictly isolate by company_id.
        $visibleProductsForAlpha = TenantContext::runAsCompany(
            $companyAlpha->id,
            static fn () => Product::query()->pluck('id')->all()
        );

        $this->assertSame([$alphaProduct->id], $visibleProductsForAlpha);
        $this->assertNotContains($betaProduct->id, $visibleProductsForAlpha);
    }
}
