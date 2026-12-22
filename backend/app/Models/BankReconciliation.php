<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BankReconciliation extends Model
{
    use BelongsToCompany, HasFactory;

    protected $fillable = [
        'company_id',
        'created_by_user_id',
        'bank_account_name',
        'statement_date',
        'reference_number',
        'entry_type',
        'amount',
        'book_balance',
        'bank_balance',
        'status',
        'remarks',
    ];

    protected function casts(): array
    {
        return [
            'company_id' => 'integer',
            'created_by_user_id' => 'integer',
            'statement_date' => 'date',
            'amount' => 'decimal:2',
            'book_balance' => 'decimal:2',
            'bank_balance' => 'decimal:2',
        ];
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }
}
