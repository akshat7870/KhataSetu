<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Product;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Product>
 */
class ProductFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'name' => fake()->words(3, true),
            'sku' => strtoupper(fake()->bothify('SKU-####')),
            'barcode' => fake()->ean13(),
            'hsn_sac_code' => '30049099',
            'batch_number' => strtoupper(fake()->bothify('BATCH-###')),
            'expiry_date' => now()->addYear()->toDateString(),
            'unit' => 'pcs',
            'purchase_price' => 80.00,
            'selling_price' => 100.00,
            'mrp' => 120.00,
            'stock_quantity' => 50.00,
            'low_stock_threshold' => 5.00,
            'gst_percent' => 18.00,
            'is_active' => true,
        ];
    }
}
