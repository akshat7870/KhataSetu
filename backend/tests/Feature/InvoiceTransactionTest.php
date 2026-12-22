<?php

namespace Tests\Feature;

use App\Enums\InvoiceStatus;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Ledger;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InvoiceTransactionTest extends TestCase
{
    use RefreshDatabase;

    public function test_intra_state_invoice_updates_stock_ledger_and_splits_cgst_sgst_atomically(): void
    {
        $company = Company::factory()->create(['state_code' => '27']);
        $adminUser = User::factory()->admin()->create(['company_id' => $company->id]);
        $customer = Customer::factory()->create([
            'company_id' => $company->id,
            'state_code' => '27',
            'current_balance' => 0.00,
        ]);
        $product = Product::factory()->create([
            'company_id' => $company->id,
            'selling_price' => 100.00,
            'stock_quantity' => 20.00,
            'gst_percent' => 18.00,
        ]);

        $token = $adminUser->createToken('pos')->plainTextToken;

        $response = $this->withToken($token)->postJson('/api/invoices', [
            'customer_id' => $customer->id,
            'invoice_number' => 'INV-2026-0001',
            'invoice_date' => '2026-12-21',
            'paid_amount' => 100.00,
            'items' => [
                [
                    'product_id' => $product->id,
                    'quantity' => 2,
                ],
            ],
        ]);

        $response
            ->assertCreated()
            ->assertJsonPath('invoice.is_inter_state', false)
            ->assertJsonPath('invoice.taxable_amount', '200.00')
            ->assertJsonPath('invoice.cgst_amount', '18.00')
            ->assertJsonPath('invoice.sgst_amount', '18.00')
            ->assertJsonPath('invoice.igst_amount', '0.00')
            ->assertJsonPath('invoice.total_amount', '236.00')
            ->assertJsonPath('invoice.status', InvoiceStatus::PartiallyPaid->value);

        $this->assertEquals('18.00', $product->fresh()->stock_quantity);
        $this->assertEquals('136.00', $customer->fresh()->current_balance);
        $this->assertDatabaseCount('ledgers', 2);
        $this->assertDatabaseHas('audit_logs', [
            'company_id' => $company->id,
            'action' => 'invoice.created',
        ]);
    }

    public function test_inter_state_invoice_applies_igst(): void
    {
        $company = Company::factory()->create(['state_code' => '27']);
        $adminUser = User::factory()->admin()->create(['company_id' => $company->id]);
        $customer = Customer::factory()->create([
            'company_id' => $company->id,
            'state_code' => '29',
        ]);
        $product = Product::factory()->create([
            'company_id' => $company->id,
            'selling_price' => 500.00,
            'stock_quantity' => 10.00,
            'gst_percent' => 12.00,
        ]);

        $token = $adminUser->createToken('pos')->plainTextToken;

        $this->withToken($token)->postJson('/api/invoices', [
            'customer_id' => $customer->id,
            'invoice_number' => 'INV-2026-0002',
            'invoice_date' => '2026-12-21',
            'items' => [
                [
                    'product_id' => $product->id,
                    'quantity' => 1,
                ],
            ],
        ])
            ->assertCreated()
            ->assertJsonPath('invoice.is_inter_state', true)
            ->assertJsonPath('invoice.cgst_amount', '0.00')
            ->assertJsonPath('invoice.sgst_amount', '0.00')
            ->assertJsonPath('invoice.igst_amount', '60.00')
            ->assertJsonPath('invoice.total_amount', '560.00');
    }

    public function test_insufficient_stock_rolls_back_entire_invoice_transaction(): void
    {
        $company = Company::factory()->create(['state_code' => '27']);
        $adminUser = User::factory()->admin()->create(['company_id' => $company->id]);
        $customer = Customer::factory()->create([
            'company_id' => $company->id,
            'state_code' => '27',
            'current_balance' => 0.00,
        ]);
        $product = Product::factory()->create([
            'company_id' => $company->id,
            'selling_price' => 100.00,
            'stock_quantity' => 3.00,
            'gst_percent' => 18.00,
        ]);

        $token = $adminUser->createToken('pos')->plainTextToken;

        $this->withToken($token)->postJson('/api/invoices', [
            'customer_id' => $customer->id,
            'invoice_number' => 'INV-2026-0003',
            'invoice_date' => '2026-12-21',
            'items' => [
                [
                    'product_id' => $product->id,
                    'quantity' => 5,
                ],
            ],
        ])->assertUnprocessable();

        $this->assertEquals('3.00', $product->fresh()->stock_quantity);
        $this->assertEquals('0.00', $customer->fresh()->current_balance);
        $this->assertSame(0, Invoice::withoutGlobalScopes()->count());
        $this->assertSame(0, Ledger::withoutGlobalScopes()->count());
    }
}
