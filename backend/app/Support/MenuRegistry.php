<?php

namespace App\Support;

use App\Enums\UserRole;
use App\Models\User;

class MenuRegistry
{
    /**
     * @return list<array{key: string, label: string, route: string, permission: string|null}>
     */
    public static function menusForUser(User $user): array
    {
        if ($user->hasRole(UserRole::Admin)) {
            return self::allAdminMenus();
        }

        if ($user->hasRole(UserRole::CharteredAccountant)) {
            return self::charteredAccountantMenus();
        }

        return self::assignedStaffMenus($user);
    }

    /**
     * @return list<array{key: string, label: string, route: string, permission: string|null}>
     */
    private static function allAdminMenus(): array
    {
        return [
            ['key' => 'dashboard', 'label' => 'Dashboard', 'route' => '/dashboard', 'permission' => null],
            ['key' => 'billing', 'label' => 'Billing & POS', 'route' => '/billing', 'permission' => 'billing.create'],
            ['key' => 'invoices', 'label' => 'Sales Invoices', 'route' => '/invoices', 'permission' => 'invoices.view'],
            ['key' => 'inventory', 'label' => 'Inventory', 'route' => '/inventory', 'permission' => 'products.view'],
            ['key' => 'customers', 'label' => 'Customers', 'route' => '/customers', 'permission' => 'customers.view'],
            ['key' => 'reports', 'label' => 'GST & Financial Reports', 'route' => '/reports', 'permission' => 'reports.view'],
            ['key' => 'accounting', 'label' => 'Vouchers & Reconciliation', 'route' => '/accounting', 'permission' => 'accounting.manage'],
            ['key' => 'staff', 'label' => 'Staff & Roles', 'route' => '/staff', 'permission' => 'staff.manage'],
            ['key' => 'settings', 'label' => 'Company Settings', 'route' => '/settings', 'permission' => 'settings.manage'],
        ];
    }

    /**
     * @return list<array{key: string, label: string, route: string, permission: string|null}>
     */
    private static function charteredAccountantMenus(): array
    {
        return [
            ['key' => 'reports_sales', 'label' => 'Sales Register', 'route' => '/ca/reports/sales', 'permission' => 'reports.view'],
            ['key' => 'reports_purchases', 'label' => 'Purchase Register', 'route' => '/ca/reports/purchases', 'permission' => 'reports.view'],
            ['key' => 'reports_ledgers', 'label' => 'Customer Ledgers', 'route' => '/ca/reports/ledgers', 'permission' => 'reports.view'],
            ['key' => 'reports_balance_sheet', 'label' => 'Balance Sheet', 'route' => '/ca/reports/balance-sheet', 'permission' => 'reports.view'],
            ['key' => 'reports_profit_and_loss', 'label' => 'Profit & Loss', 'route' => '/ca/reports/profit-and-loss', 'permission' => 'reports.view'],
            ['key' => 'reports_gstr', 'label' => 'GSTR-1 / 2B / 3B', 'route' => '/ca/reports/gst', 'permission' => 'reports.view'],
            ['key' => 'journal_vouchers', 'label' => 'Journal Vouchers', 'route' => '/ca/journal-vouchers', 'permission' => 'accounting.jv'],
            ['key' => 'bank_reconciliation', 'label' => 'Bank Reconciliation', 'route' => '/ca/bank-reconciliations', 'permission' => 'accounting.reconcile'],
        ];
    }

    /**
     * Staff members see billing plus only the menus explicitly assigned via their permissions array.
     *
     * @return list<array{key: string, label: string, route: string, permission: string|null}>
     */
    private static function assignedStaffMenus(User $user): array
    {
        $staffMenuCatalog = [
            ['key' => 'billing', 'label' => 'Create Bill', 'route' => '/billing', 'permission' => 'billing.create'],
            ['key' => 'invoices', 'label' => 'Sales Invoices', 'route' => '/invoices', 'permission' => 'invoices.view'],
            ['key' => 'inventory', 'label' => 'Products & Stock', 'route' => '/inventory', 'permission' => 'products.view'],
            ['key' => 'customers', 'label' => 'Customers', 'route' => '/customers', 'permission' => 'customers.view'],
        ];

        $assignedMenus = [];

        foreach ($staffMenuCatalog as $menuItem) {
            if ($menuItem['key'] === 'billing' || $user->hasPermission($menuItem['permission'])) {
                $assignedMenus[] = $menuItem;
            }
        }

        return $assignedMenus;
    }
}
