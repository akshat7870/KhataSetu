<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreJournalVoucherRequest extends FormRequest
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
            'voucher_number' => [
                'nullable',
                'string',
                'max:64',
                Rule::unique('journal_vouchers', 'voucher_number')->where('company_id', $companyId),
            ],
            'voucher_date' => ['required', 'date'],
            'debit_account' => ['required', 'string', 'max:255'],
            'credit_account' => ['required', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'narration' => ['nullable', 'string'],
            'customer_id' => [
                'nullable',
                'integer',
                Rule::exists('customers', 'id')->where('company_id', $companyId),
            ],
            'customer_entry_type' => ['nullable', Rule::in(['debit', 'credit'])],
        ];
    }
}
