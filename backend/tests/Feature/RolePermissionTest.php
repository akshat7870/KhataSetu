<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RolePermissionTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_view_financial_summary_and_update_company_settings(): void
    {
        $company = Company::factory()->create([
            'state_code' => '27',
            'bank_balance' => 50000.00,
            'cash_balance' => 12000.00,
        ]);
        $adminUser = User::factory()->admin()->create(['company_id' => $company->id]);
        $customer = Customer::factory()->create(['company_id' => $company->id, 'state_code' => '27']);

        Invoice::query()->create([
            'company_id' => $company->id,
            'customer_id' => $customer->id,
            'created_by_user_id' => $adminUser->id,
            'invoice_number' => 'INV-2026-0001',
            'invoice_date' => '2026-12-21',
            'taxable_amount' => 1000.00,
            'total_amount' => 1180.00,
        ]);

        Purchase::factory()->create([
            'company_id' => $company->id,
            'taxable_amount' => 400.00,
            'total_amount' => 472.00,
        ]);

        $token = $adminUser->createToken('admin')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/admin/financial-summary')
            ->assertOk()
            ->assertJsonPath('total_sales', '1000.00')
            ->assertJsonPath('total_purchases', '400.00')
            ->assertJsonPath('total_profit', '600.00')
            ->assertJsonPath('bank_balance', '50000.00');

        $this->withToken($token)
            ->putJson('/api/settings', [
                'invoice_prefix' => 'KS',
                'bank_balance' => 55000.00,
            ])
            ->assertOk()
            ->assertJsonPath('company.invoice_prefix', 'KS')
            ->assertJsonPath('company.bank_balance', '55000.00');
    }

    public function test_staff_can_create_bills_and_view_only_assigned_menus(): void
    {
        $company = Company::factory()->create(['state_code' => '27']);
        $staffUser = User::factory()->create([
            'company_id' => $company->id,
            'role' => UserRole::Staff,
            'permissions' => ['products.view'],
        ]);
        $customer = Customer::factory()->create(['company_id' => $company->id, 'state_code' => '27']);
        $product = Product::factory()->create([
            'company_id' => $company->id,
            'selling_price' => 100.00,
            'stock_quantity' => 10.00,
            'gst_percent' => 18.00,
        ]);

        $token = $staffUser->createToken('staff')->plainTextToken;

        // Assigned menus include billing + products.view, excluding customers.
        $this->withToken($token)
            ->getJson('/api/menus')
            ->assertOk()
            ->assertJsonCount(2, 'menus')
            ->assertJsonPath('menus.0.key', 'billing')
            ->assertJsonPath('menus.1.key', 'inventory');

        $this->withToken($token)->getJson('/api/products')->assertOk();
        $this->withToken($token)->getJson('/api/customers')->assertForbidden();
        $this->withToken($token)->getJson('/api/admin/financial-summary')->assertForbidden();
        $this->withToken($token)->getJson('/api/ca/reports/sales')->assertForbidden();
        $this->withToken($token)->getJson('/api/ca/audit-logs')->assertForbidden();

        $this->withToken($token)->postJson('/api/invoices', [
            'customer_id' => $customer->id,
            'invoice_date' => '2026-12-21',
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1],
            ],
        ])->assertCreated();
    }

    public function test_ca_can_view_export_reports_and_create_jv_and_reconciliation_but_cannot_edit_bills_or_stock(): void
    {
        $company = Company::factory()->create(['state_code' => '27', 'bank_balance' => 10000.00]);
        $adminUser = User::factory()->admin()->create(['company_id' => $company->id]);
        $caUser = User::factory()->create([
            'company_id' => $company->id,
            'role' => UserRole::CharteredAccountant,
            'permissions' => [],
        ]);
        $customer = Customer::factory()->create([
            'company_id' => $company->id,
            'state_code' => '27',
            'gstin' => '27AAACB2894G1Z9',
            'current_balance' => 118.00,
        ]);
        $product = Product::factory()->create([
            'company_id' => $company->id,
            'purchase_price' => 80.00,
            'selling_price' => 100.00,
            'stock_quantity' => 10.00,
            'gst_percent' => 18.00,
        ]);
        $invoice = Invoice::query()->create([
            'company_id' => $company->id,
            'customer_id' => $customer->id,
            'created_by_user_id' => $adminUser->id,
            'invoice_number' => 'INV-2026-0001',
            'invoice_date' => '2026-12-21',
            'taxable_amount' => 100.00,
            'cgst_amount' => 9.00,
            'sgst_amount' => 9.00,
            'igst_amount' => 0.00,
            'total_tax_amount' => 18.00,
            'total_amount' => 118.00,
        ]);
        Purchase::factory()->create([
            'company_id' => $company->id,
            'taxable_amount' => 50.00,
            'cgst_amount' => 4.50,
            'sgst_amount' => 4.50,
            'igst_amount' => 0.00,
            'total_tax_amount' => 9.00,
            'total_amount' => 59.00,
        ]);

        $caToken = $caUser->createToken('ca')->plainTextToken;

        // CA can view and export all financial and GST reports.
        $this->withToken($caToken)->getJson('/api/ca/reports/sales')->assertOk();
        $this->withToken($caToken)->getJson('/api/ca/reports/purchases')->assertOk();
        $this->withToken($caToken)->getJson('/api/ca/reports/ledgers')->assertOk();
        $this->withToken($caToken)->getJson('/api/ca/reports/balance-sheet')->assertOk();
        $this->withToken($caToken)->getJson('/api/ca/reports/profit-and-loss')
            ->assertOk()
            ->assertJsonPath('net_profit', '50.00');
        $this->withToken($caToken)->getJson('/api/ca/reports/gstr-1')->assertOk();
        $this->withToken($caToken)->getJson('/api/ca/reports/gstr-2b')->assertOk();
        $this->withToken($caToken)->getJson('/api/ca/reports/gstr-3b')
            ->assertOk()
            ->assertJsonPath('net_tax_payable.cgst', '4.50')
            ->assertJsonPath('net_tax_payable.sgst', '4.50');
        $this->withToken($caToken)->getJson('/api/ca/audit-logs')->assertOk();

        $excelResponse = $this->withToken($caToken)->get('/api/ca/reports/sales?format=excel');
        $excelResponse->assertOk();
        $this->assertStringContainsString('application/vnd.ms-excel', (string) $excelResponse->headers->get('Content-Type'));

        // CA can create Journal Vouchers and Bank Reconciliations.
        $this->withToken($caToken)->postJson('/api/ca/journal-vouchers', [
            'voucher_date' => '2026-12-21',
            'debit_account' => 'Bad Debts',
            'credit_account' => $customer->name,
            'amount' => 18.00,
            'narration' => 'Year-end write-off adjustment',
            'customer_id' => $customer->id,
            'customer_entry_type' => 'credit',
        ])->assertCreated();

        $this->assertEquals('100.00', $customer->fresh()->current_balance);

        $this->withToken($caToken)->postJson('/api/ca/bank-reconciliations', [
            'bank_account_name' => 'HDFC Current A/C',
            'statement_date' => '2026-12-21',
            'reference_number' => 'BANK-CHG-01',
            'entry_type' => 'debit',
            'amount' => 250.00,
            'status' => 'adjusted',
            'remarks' => 'Bank SMS charges',
        ])->assertCreated();

        $this->assertEquals('9750.00', $company->fresh()->bank_balance);

        // CA is strictly blocked from creating, editing, or deleting sales bills and stock items.
        $this->withToken($caToken)->postJson('/api/invoices', [
            'customer_id' => $customer->id,
            'invoice_date' => '2026-12-21',
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ])->assertForbidden();

        $this->withToken($caToken)->putJson("/api/invoices/{$invoice->id}", [
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ])->assertForbidden();

        $this->withToken($caToken)->deleteJson("/api/invoices/{$invoice->id}")->assertForbidden();

        $this->withToken($caToken)->postJson('/api/products', [
            'name' => 'Blocked Stock',
            'purchase_price' => 10,
            'selling_price' => 20,
            'stock_quantity' => 5,
            'gst_percent' => 18,
        ])->assertForbidden();

        $this->withToken($caToken)->putJson("/api/products/{$product->id}", [
            'stock_quantity' => 999,
        ])->assertForbidden();

        $this->withToken($caToken)->deleteJson("/api/products/{$product->id}")->assertForbidden();
    }
}
