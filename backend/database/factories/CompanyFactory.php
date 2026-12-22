<?php

namespace Database\Factories;

use App\Models\Company;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Company>
 */
class CompanyFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->company(),
            'legal_name' => fake()->company().' Pvt Ltd',
            'gstin' => '27ABCDE1234F1Z5',
            'pan' => 'ABCDE1234F',
            'email' => fake()->companyEmail(),
            'phone' => fake()->numerify('98########'),
            'address' => fake()->address(),
            'state_code' => '27',
            'currency' => 'INR',
            'financial_year_start_month' => 4,
            'is_active' => true,
        ];
    }
}
