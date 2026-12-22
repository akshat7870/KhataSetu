<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\Company;
use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $company = Company::query()->create([
            'name' => 'Khata Setu Demo Traders',
            'legal_name' => 'Khata Setu Demo Traders Private Limited',
            'gstin' => '27AABCK1234F1Z5',
            'pan' => 'AABCK1234F',
            'email' => 'owner@khatasetu.local',
            'phone' => '9876543210',
            'state_code' => '27',
            'currency' => 'INR',
            'is_active' => true,
        ]);

        User::query()->create([
            'company_id' => $company->id,
            'name' => 'Demo Admin',
            'email' => 'admin@khatasetu.local',
            'role' => UserRole::Admin,
            'permissions' => ['*'],
            'is_active' => true,
            'password' => 'Password@123',
        ]);
    }
}
