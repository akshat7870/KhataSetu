<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Customer;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BillingPdfAndAuditTest extends TestCase
{
    use RefreshDatabase;

    public function test_decimal_precision_gst_split_and_pdf_generation_work_for_whatsapp_sharing(): void
    {
        $company = Company::factory()->create(['state_code' => '27', 'name' => 'Khata Setu Traders']);
        $adminUser = User::factory()->admin()->create(['company_id' => $company->id]);
        $customer = Customer::factory()->create(['company_id' => $company->id, 'state_code' => '27']);
        $product = Product::factory()->create([
            'company_id' => $company->id,
            'selling_price' => 33.33,
            'stock_quantity' => 10.00,
            'gst_percent' => 5.00,
        ]);

        $token = $adminUser->createToken('admin')->plainTextToken;

        // 33.33 * 5% = 1.6665 -> rounded half-up to 1.67; split CGST 0.84 + SGST 0.83 = 1.67.
        $createResponse = $this->withToken($token)->postJson('/api/invoices', [
            'customer_id' => $customer->id,
            'invoice_date' => '2026-12-21',
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ]);

        $createResponse
            ->assertCreated()
            ->assertJsonPath('invoice.taxable_amount', '33.33')
            ->assertJsonPath('invoice.cgst_amount', '0.84')
            ->assertJsonPath('invoice.sgst_amount', '0.83')
            ->assertJsonPath('invoice.total_tax_amount', '1.67')
            ->assertJsonPath('invoice.total_amount', '35.00');

        $invoiceId = $createResponse->json('invoice.id');

        $pdfResponse = $this->withToken($token)->get("/api/invoices/{$invoiceId}/pdf");
        $pdfResponse->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $pdfResponse->headers->get('Content-Type'));
        $this->assertStringStartsWith('%PDF-', $pdfResponse->getContent());
    }

    public function test_invoice_edit_and_delete_update_stock_balance_and_audit_logs(): void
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
            'stock_quantity' => 10.00,
            'gst_percent' => 18.00,
        ]);

        $token = $adminUser->createToken('admin')->plainTextToken;

        $createResponse = $this->withToken($token)->postJson('/api/invoices', [
            'customer_id' => $customer->id,
            'invoice_date' => '2026-12-21',
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
        ])->assertCreated();

        $invoiceId = $createResponse->json('invoice.id');
        $this->assertEquals('8.00', $product->fresh()->stock_quantity);
        $this->assertEquals('236.00', $customer->fresh()->current_balance);

        // Edit quantity from 2 to 4 -> stock becomes 6.00, balance becomes 472.00.
        $this->withToken($token)->putJson("/api/invoices/{$invoiceId}", [
            'items' => [['product_id' => $product->id, 'quantity' => 4]],
        ])->assertOk();

        $this->assertEquals('6.00', $product->fresh()->stock_quantity);
        $this->assertEquals('472.00', $customer->fresh()->current_balance);
        $this->assertDatabaseHas('audit_logs', [
            'company_id' => $company->id,
            'user_id' => $adminUser->id,
            'action' => 'invoice.updated',
        ]);

        // Delete invoice -> stock restores to 10.00, balance returns to 0.00.
        $this->withToken($token)->deleteJson("/api/invoices/{$invoiceId}")->assertOk();

        $this->assertEquals('10.00', $product->fresh()->stock_quantity);
        $this->assertEquals('0.00', $customer->fresh()->current_balance);
        $this->assertDatabaseHas('audit_logs', [
            'company_id' => $company->id,
            'user_id' => $adminUser->id,
            'action' => 'invoice.deleted',
        ]);
    }
}
