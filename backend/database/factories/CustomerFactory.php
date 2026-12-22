<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Customer;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Customer>
 */
class CustomerFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'phone' => fake()->numerify('98########'),
            'gstin' => '27AAACB2894G1Z9',
            'billing_address' => fake()->address(),
            'shipping_address' => fake()->address(),
            'state_code' => '27',
            'opening_balance' => 0.00,
            'current_balance' => 0.00,
            'is_active' => true,
        ];
    }
}
