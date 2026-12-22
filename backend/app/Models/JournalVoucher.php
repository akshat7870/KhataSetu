<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class JournalVoucher extends Model
{
    use BelongsToCompany, HasFactory;

    protected $fillable = [
        'company_id',
        'created_by_user_id',
        'customer_id',
        'voucher_number',
        'voucher_date',
        'debit_account',
        'credit_account',
        'amount',
        'narration',
    ];

    protected function casts(): array
    {
        return [
            'company_id' => 'integer',
            'created_by_user_id' => 'integer',
            'customer_id' => 'integer',
            'voucher_date' => 'date',
            'amount' => 'decimal:2',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }
}
