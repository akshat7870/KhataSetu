<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Users can update only personal details; role, permissions, and company_id stay read-only.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $authenticatedUser = $this->user();
        $isChangingEmail = $this->filled('email')
            && strtolower(trim((string) $this->input('email'))) !== strtolower((string) $authenticatedUser?->email);

        return [
            'name' => ['sometimes', 'string', 'max:255'],
            'email' => [
                'sometimes',
                'email',
                'max:255',
                Rule::unique('users', 'email')->ignore($authenticatedUser?->id),
            ],
            'phone' => ['nullable', 'string', 'max:20'],
            'current_password' => [
                Rule::requiredIf($isChangingEmail || $this->filled('new_password')),
                'nullable',
                'string',
            ],
            'new_password' => ['nullable', 'string', 'min:8'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'email.unique' => 'This email ID is already in use by another account.',
            'current_password.required' => 'Enter your current password to change your email ID or password.',
        ];
    }
}
