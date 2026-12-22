<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SyncBillsRequest extends FormRequest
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
        $companyId = $this->user()?->company_id;

        return [
            'bills' => ['required', 'array', 'min:1'],
            'bills.*.client_uuid' => ['required', 'string', 'max:64', 'distinct'],
            'bills.*.customer_id' => [
                'required',
                'integer',
                Rule::exists('customers', 'id')->where('company_id', $companyId),
            ],
            'bills.*.invoice_date' => ['required', 'date'],
            'bills.*.due_date' => ['nullable', 'date'],
            'bills.*.place_of_supply_state_code' => ['nullable', 'string', 'size:2'],
            'bills.*.paid_amount' => ['nullable', 'numeric', 'min:0'],
            'bills.*.notes' => ['nullable', 'string'],
            'bills.*.items' => ['required', 'array', 'min:1'],
            'bills.*.items.*.product_id' => [
                'required',
                'integer',
                Rule::exists('products', 'id')->where('company_id', $companyId),
            ],
            'bills.*.items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'bills.*.items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'bills.*.items.*.discount_amount' => ['nullable', 'numeric', 'min:0'],
        ];
    }
}
