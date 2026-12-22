<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCompanySettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'max:255'],
            'legal_name' => ['nullable', 'string', 'max:255'],
            'gstin' => ['nullable', 'string', 'size:15'],
            'pan' => ['nullable', 'string', 'size:10'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:20'],
            'address' => ['nullable', 'string'],
            'state_code' => ['nullable', 'string', 'size:2'],
            'invoice_prefix' => ['nullable', 'string', 'max:20'],
            'financial_year_start_month' => ['nullable', 'integer', 'between:1,12'],
            'bank_balance' => ['nullable', 'numeric'],
            'cash_balance' => ['nullable', 'numeric'],
        ];
    }
}
