<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', function (Blueprint $table) {
            $table->string('invoice_prefix', 20)->default('INV')->after('financial_year_start_month');
            $table->unsignedBigInteger('next_invoice_sequence')->default(1)->after('invoice_prefix');
            $table->decimal('bank_balance', 12, 2)->default(0)->after('next_invoice_sequence');
            $table->decimal('cash_balance', 12, 2)->default(0)->after('bank_balance');
        });

        Schema::table('invoices', function (Blueprint $table) {
            $table->string('client_uuid', 64)->nullable()->after('created_by_user_id');
            $table->unique(['company_id', 'client_uuid']);
        });
    }

    public function down(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->dropUnique(['company_id', 'client_uuid']);
            $table->dropColumn('client_uuid');
        });

        Schema::table('companies', function (Blueprint $table) {
            $table->dropColumn([
                'invoice_prefix',
                'next_invoice_sequence',
                'bank_balance',
                'cash_balance',
            ]);
        });
    }
};
