<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreBankReconciliationRequest extends FormRequest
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
            'bank_account_name' => ['required', 'string', 'max:255'],
            'statement_date' => ['required', 'date'],
            'reference_number' => ['nullable', 'string', 'max:64'],
            'entry_type' => ['required', Rule::in(['credit', 'debit'])],
            'amount' => ['required', 'numeric', 'gt:0'],
            'book_balance' => ['nullable', 'numeric'],
            'bank_balance' => ['nullable', 'numeric'],
            'status' => ['nullable', Rule::in(['matched', 'unmatched', 'adjusted'])],
            'remarks' => ['nullable', 'string'],
        ];
    }
}
