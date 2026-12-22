<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Purchase;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Purchase>
 */
class PurchaseFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'supplier_name' => fake()->company(),
            'supplier_gstin' => '27AABCS1234F1Z5',
            'supplier_state_code' => '27',
            'bill_number' => strtoupper(fake()->bothify('PUR-####')),
            'bill_date' => now()->toDateString(),
            'is_inter_state' => false,
            'taxable_amount' => 100.00,
            'cgst_amount' => 9.00,
            'sgst_amount' => 9.00,
            'igst_amount' => 0.00,
            'total_tax_amount' => 18.00,
            'total_amount' => 118.00,
            'itc_eligible' => true,
        ];
    }
}
