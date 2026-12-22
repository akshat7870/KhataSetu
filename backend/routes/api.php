<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CharteredAccountantController;
use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\MenuController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\StaffController;
use App\Http\Controllers\Api\SyncController;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login']);

Route::middleware(['auth:sanctum', 'tenant.active'])->group(function (): void {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::put('/profile', [AuthController::class, 'updateProfile']);
    Route::patch('/profile', [AuthController::class, 'updateProfile']);
    Route::patch('/profile/presence', [AuthController::class, 'updatePresence']);
    Route::get('/menus', [MenuController::class, 'index']);

    // Read-only invoice access and PDF generation for WhatsApp sharing.
    Route::get('/invoices', [InvoiceController::class, 'index']);
    Route::get('/invoices/{id}', [InvoiceController::class, 'show']);
    Route::get('/invoices/{id}/pdf', [InvoiceController::class, 'downloadPdf']);

    // Billing and offline sync routes: available to Admin and Staff, strictly blocked for CA.
    Route::middleware('role:admin,staff')->group(function (): void {
        Route::post('/invoices', [InvoiceController::class, 'store']);
        Route::put('/invoices/{id}', [InvoiceController::class, 'update']);
        Route::patch('/invoices/{id}', [InvoiceController::class, 'update']);
        Route::delete('/invoices/{id}', [InvoiceController::class, 'destroy']);

        Route::post('/sync/bills', [SyncController::class, 'syncBills']);
        Route::get('/sync/masters', [SyncController::class, 'syncMasters']);

        Route::get('/products', [ProductController::class, 'index'])->middleware('permission:products.view');
        Route::post('/products', [ProductController::class, 'store'])->middleware('permission:products.manage');
        Route::put('/products/{id}', [ProductController::class, 'update'])->middleware('permission:products.manage');
        Route::patch('/products/{id}', [ProductController::class, 'update'])->middleware('permission:products.manage');
        Route::delete('/products/{id}', [ProductController::class, 'destroy'])->middleware('permission:products.manage');
        Route::post('/products/{id}/images', [ProductController::class, 'uploadImages'])->middleware('permission:products.manage');
        Route::patch('/products/{id}/images/{imageId}/primary', [ProductController::class, 'setPrimaryImage'])->middleware('permission:products.manage');
        Route::delete('/products/{id}/images/{imageId}', [ProductController::class, 'deleteImage'])->middleware('permission:products.manage');

        Route::get('/customers', [CustomerController::class, 'index'])->middleware('permission:customers.view');
        Route::post('/customers', [CustomerController::class, 'store'])->middleware('permission:customers.manage');
    });

    // Admin-only routes: staff management, profit/bank balance summary, and company settings.
    Route::middleware('role:admin')->group(function (): void {
        Route::get('/staff', [StaffController::class, 'index']);
        Route::post('/staff/create', [StaffController::class, 'create']);
        Route::patch('/staff/{id}/toggle-status', [StaffController::class, 'toggleStatus']);

        Route::get('/admin/financial-summary', [AdminController::class, 'financialSummary']);
        Route::get('/settings', [AdminController::class, 'showSettings']);
        Route::put('/settings', [AdminController::class, 'updateSettings']);
        Route::patch('/settings', [AdminController::class, 'updateSettings']);
    });

    // Chartered Accountant (CA) and Admin routes: reports (JSON/Excel), Journal Vouchers, and Bank Reconciliation.
    Route::middleware('role:admin,ca')->prefix('ca')->group(function (): void {
        Route::get('/reports/sales', [CharteredAccountantController::class, 'salesReport']);
        Route::get('/reports/purchases', [CharteredAccountantController::class, 'purchasesReport']);
        Route::get('/reports/ledgers', [CharteredAccountantController::class, 'ledgersReport']);
        Route::get('/reports/balance-sheet', [CharteredAccountantController::class, 'balanceSheetReport']);
        Route::get('/reports/profit-and-loss', [CharteredAccountantController::class, 'profitAndLossReport']);
        Route::get('/reports/gstr-1', [CharteredAccountantController::class, 'gstr1Report']);
        Route::get('/reports/gstr-2b', [CharteredAccountantController::class, 'gstr2bReport']);
        Route::get('/reports/gstr-3b', [CharteredAccountantController::class, 'gstr3bReport']);

        Route::get('/journal-vouchers', [CharteredAccountantController::class, 'indexJournalVouchers']);
        Route::post('/journal-vouchers', [CharteredAccountantController::class, 'storeJournalVoucher']);

        Route::get('/bank-reconciliations', [CharteredAccountantController::class, 'indexBankReconciliations']);
        Route::post('/bank-reconciliations', [CharteredAccountantController::class, 'storeBankReconciliation']);

        Route::get('/audit-logs', [CharteredAccountantController::class, 'auditLogs']);
    });
});
