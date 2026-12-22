import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  IndianRupee,
  Landmark,
  ReceiptText,
  Wallet,
} from 'lucide-react';
import {
  fetchCustomers,
  fetchFinancialSummary,
  fetchInventoryProducts,
  fetchInvoices,
} from '../api/dashboardApi';
import { DashboardLayout } from '../components/DashboardLayout';
import { StatCard } from '../components/StatCard';
import { useAuth } from '../hooks/useAuth';
import type { FinancialSummary, Product } from '../types';

interface DashboardState {
  todaysSales: number;
  pendingReceivables: number;
  financialSummary: FinancialSummary | null;
  lowStockProducts: Product[];
  expiringProducts: Product[];
}

function formatInr(amount: number | string): string {
  const numericAmount = Number(amount);

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(Number.isNaN(numericAmount) ? 0 : numericAmount);
}

function isExpiringWithinDays(expiryDateString: string | null, daysWindow: number): boolean {
  if (!expiryDateString) {
    return false;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const cutoffDate = new Date(today);
  cutoffDate.setDate(cutoffDate.getDate() + daysWindow);

  const expiryDate = new Date(expiryDateString);
  return expiryDate <= cutoffDate;
}

export function DashboardPage() {
  const { user, visibleMenuItems } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [dashboardState, setDashboardState] = useState<DashboardState>({
    todaysSales: 0,
    pendingReceivables: 0,
    financialSummary: null,
    lowStockProducts: [],
    expiringProducts: [],
  });

  useEffect(() => {
    if (!user || user.role !== 'admin') {
      setIsLoading(false);
      return;
    }

    const loadAdminDashboard = async () => {
      setIsLoading(true);
      try {
        const [financialSummary, invoices, customers, products] = await Promise.all([
          fetchFinancialSummary(),
          fetchInvoices(),
          fetchCustomers(),
          fetchInventoryProducts(),
        ]);

        const todayDateString = new Date().toISOString().slice(0, 10);

        const todaysSales = invoices
          .filter((invoice) => invoice.invoice_date.slice(0, 10) === todayDateString && invoice.status !== 'cancelled')
          .reduce((accumulator, invoice) => accumulator + Number(invoice.total_amount), 0);

        const pendingReceivables = customers.reduce((accumulator, customer) => {
          const customerBalance = Number(customer.current_balance);
          return customerBalance > 0 ? accumulator + customerBalance : accumulator;
        }, 0);

        const lowStockProducts = products.filter(
          (product) => Number(product.stock_quantity) <= Number(product.low_stock_threshold)
        );

        const expiringProducts = products.filter((product) =>
          isExpiringWithinDays(product.expiry_date, 30)
        );

        setDashboardState({
          todaysSales,
          pendingReceivables,
          financialSummary,
          lowStockProducts,
          expiringProducts,
        });
      } finally {
        setIsLoading(false);
      }
    };

    void loadAdminDashboard();
  }, [user]);

  if (user?.role !== 'admin') {
    return (
      <DashboardLayout pageTitle="Workspace Overview">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-lg font-semibold text-slate-900">Welcome, {user?.name}</h2>
          <p className="mt-1 text-sm text-slate-600">
            You are signed in as <span className="font-semibold uppercase">{user?.role}</span>. Only menus and modules assigned to your role are enabled.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleMenuItems.map((menuItem) => (
              <Link
                key={menuItem.key}
                to={menuItem.path}
                className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <p className="font-semibold text-slate-900">{menuItem.label}</p>
                <p className="mt-1 text-xs text-slate-500">Open module</p>
              </Link>
            ))}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout pageTitle="Admin Dashboard">
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((skeletonKey) => (
            <div key={skeletonKey} className="h-28 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Primary Financial KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Today's Sales"
              value={formatInr(dashboardState.todaysSales)}
              subtitle="Invoices issued today"
              icon={IndianRupee}
              tone="indigo"
            />
            <StatCard
              title="Bank Balance"
              value={formatInr(dashboardState.financialSummary?.bank_balance ?? 0)}
              subtitle="Current company bank account"
              icon={Landmark}
              tone="emerald"
            />
            <StatCard
              title="Cash Balance"
              value={formatInr(dashboardState.financialSummary?.cash_balance ?? 0)}
              subtitle="Cash in hand"
              icon={Wallet}
              tone="sky"
            />
            <StatCard
              title="Pending Receivables"
              value={formatInr(dashboardState.pendingReceivables)}
              subtitle="Total customer dues"
              icon={ReceiptText}
              tone="amber"
            />
          </div>

          {/* Alerts Section: Low-Stock & Expiry */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  <h2 className="text-base font-semibold text-slate-900">Low-Stock Alerts</h2>
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  {dashboardState.lowStockProducts.length} items
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {dashboardState.lowStockProducts.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-slate-500">
                    All products are above their low-stock thresholds.
                  </p>
                ) : (
                  dashboardState.lowStockProducts.slice(0, 6).map((product) => (
                    <div key={product.id} className="flex items-center justify-between px-5 py-3">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{product.name}</p>
                        <p className="text-xs text-slate-500">
                          Batch: {product.batch_number ?? 'N/A'} | Min threshold: {product.low_stock_threshold} {product.unit}
                        </p>
                      </div>
                      <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                        {product.stock_quantity} {product.unit} left
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <CalendarClock className="h-5 w-5 text-rose-600" />
                  <h2 className="text-base font-semibold text-slate-900">Expiry Alerts (Next 30 Days)</h2>
                </div>
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                  {dashboardState.expiringProducts.length} items
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {dashboardState.expiringProducts.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-slate-500">
                    No expired or near-expiry batches found.
                  </p>
                ) : (
                  dashboardState.expiringProducts.slice(0, 6).map((product) => (
                    <div key={product.id} className="flex items-center justify-between px-5 py-3">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{product.name}</p>
                        <p className="text-xs text-slate-500">
                          Batch: {product.batch_number ?? 'N/A'} | Stock: {product.stock_quantity} {product.unit}
                        </p>
                      </div>
                      <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                        Exp: {product.expiry_date?.slice(0, 10)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
