import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  RefreshCw,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useDialog } from '../hooks/useDialog';
import { useOfflineSync } from '../hooks/useOfflineSync';

interface DashboardLayoutProps {
  pageTitle: string;
  children: ReactNode;
}

const MENU_ICON_MAP: Record<string, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  billing: Receipt,
  inventory: Package,
  ca_reports: FileSpreadsheet,
  staff: Users,
  profile: UserCircle,
};

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  staff: 'Staff',
  ca: 'Chartered Accountant',
};

export function DashboardLayout({ pageTitle, children }: DashboardLayoutProps) {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const { user, visibleMenuItems, logout } = useAuth();
  const { showConfirm } = useDialog();
  const { pendingSyncCount, isOnline, isSyncing, syncPendingBillsNow } = useOfflineSync();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    if (pendingSyncCount > 0) {
      const confirmed = await showConfirm({
        title: 'Pending Offline Bills',
        message: `You have ${pendingSyncCount} offline bill(s) waiting to sync. Logging out before syncing keeps them un-uploaded until you sign back in. Continue logging out?`,
        confirmText: 'Sign Out Anyway',
        cancelText: 'Stay Signed In',
        variant: 'warning',
        danger: true,
      });

      if (!confirmed) {
        return;
      }
    }

    await logout();
    navigate('/login', { replace: true });
  };

  const renderNavigationLinks = () => (
    <nav className="mt-6 space-y-1 px-3">
      {visibleMenuItems.map((menuItem) => {
        const IconComponent = MENU_ICON_MAP[menuItem.key] ?? LayoutDashboard;
        const isActiveRoute = location.pathname === menuItem.path;

        return (
          <Link
            key={menuItem.key}
            to={menuItem.path}
            onClick={() => setIsMobileSidebarOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              isActiveRoute
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <IconComponent className="h-4 w-4 shrink-0" />
            <span>{menuItem.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Mobile Sidebar Overlay */}
      {isMobileSidebarOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setIsMobileSidebarOpen(false)}
          />
          <aside className="relative z-50 flex w-64 flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-bold text-white">
                  KS
                </div>
                <span className="text-base font-bold text-slate-900">Khata Setu</span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileSidebarOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close sidebar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderNavigationLinks()}</div>
          </aside>
        </div>
      ) : null}

      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
            KS
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">Khata Setu</p>
            <p className="flex items-center gap-1 truncate text-xs text-slate-500">
              <Building2 className="h-3 w-3 shrink-0" />
              <span className="truncate">{user?.company?.name ?? 'Cloud Billing'}</span>
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">{renderNavigationLinks()}</div>

        <div className="border-t border-slate-200 p-4">
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-lg font-semibold text-slate-900">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-3">
            {pendingSyncCount > 0 ? (
              <button
                type="button"
                onClick={() => void syncPendingBillsNow()}
                disabled={!isOnline || isSyncing}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-200 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Pending Sync: {pendingSyncCount}</span>
              </button>
            ) : null}

            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-900">{user?.name}</p>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
            <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
              {ROLE_LABELS[user?.role ?? ''] ?? user?.role}
            </span>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-rose-600 lg:hidden"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
