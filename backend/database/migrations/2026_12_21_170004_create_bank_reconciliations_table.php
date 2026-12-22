<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bank_reconciliations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('bank_account_name');
            $table->date('statement_date');
            $table->string('reference_number', 64)->nullable();
            $table->enum('entry_type', ['credit', 'debit']);
            $table->decimal('amount', 12, 2);
            $table->decimal('book_balance', 12, 2)->default(0);
            $table->decimal('bank_balance', 12, 2)->default(0);
            $table->enum('status', ['matched', 'unmatched', 'adjusted'])->default('matched');
            $table->text('remarks')->nullable();
            $table->timestamps();

            $table->index('company_id');
            $table->index(['company_id', 'statement_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bank_reconciliations');
    }
};
