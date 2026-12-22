import { useEffect, useState, type FormEvent } from 'react';
import { Power, UserPlus } from 'lucide-react';
import { AxiosError } from 'axios';
import { createStaffMember, fetchStaffMembers, toggleStaffActiveStatus } from '../api/staffApi';
import { DashboardLayout } from '../components/DashboardLayout';
import { useAuth } from '../hooks/useAuth';
import type { CreateStaffPayload, User, UserRole } from '../types';

const AVAILABLE_PERMISSIONS = [
  { key: 'billing.create', label: 'Create Bills / POS' },
  { key: 'invoices.view', label: 'View Sales Invoices' },
  { key: 'products.view', label: 'View Inventory' },
  { key: 'products.manage', label: 'Add & Edit Products' },
  { key: 'products.cost_view', label: 'View Purchase Cost & Margin' },
  { key: 'customers.view', label: 'View Customers' },
  { key: 'customers.manage', label: 'Add Customers' },
];

function formatLastSeen(lastSeenAt?: string | null): string {
  if (!lastSeenAt) {
    return 'Never seen';
  }

  const seenDate = new Date(lastSeenAt);
  if (Number.isNaN(seenDate.getTime())) {
    return 'Unknown';
  }

  const diffMinutes = Math.floor((Date.now() - seenDate.getTime()) / 60000);
  if (diffMinutes < 1) {
    return 'Just now';
  }
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }

  return seenDate.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function StaffManagementPage() {
  const { user: currentAdminUser } = useAuth();
  const [staffMembers, setStaffMembers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState<number | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [formState, setFormState] = useState<CreateStaffPayload>({
    name: '',
    phone: '',
    email: '',
    password: '',
    role: 'staff',
    permissions: ['billing.create', 'products.view'],
  });

  const loadStaffDirectory = async () => {
    setIsLoading(true);
    try {
      const staffList = await fetchStaffMembers();
      setStaffMembers(staffList);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadStaffDirectory();
  }, []);

  const handlePermissionToggle = (permissionKey: string) => {
    setFormState((previousState) => {
      const exists = previousState.permissions.includes(permissionKey);
      const updatedPermissions = exists
        ? previousState.permissions.filter((item) => item !== permissionKey)
        : [...previousState.permissions, permissionKey];

      return { ...previousState, permissions: updatedPermissions };
    });
  };

  const handleCreateStaff = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);
    setIsSubmitting(true);

    try {
      const createdUser = await createStaffMember(formState);
      setStaffMembers((previousList) => [createdUser, ...previousList]);
      setFeedbackMessage(`Created account for ${createdUser.name}.`);
      setFormState({
        name: '',
        phone: '',
        email: '',
        password: '',
        role: 'staff',
        permissions: ['billing.create', 'products.view'],
      });
    } catch (error: unknown) {
      if (error instanceof AxiosError) {
        const apiMessage = (error.response?.data as { message?: string } | undefined)?.message;
        setErrorMessage(apiMessage ?? 'Could not create staff user.');
      } else {
        setErrorMessage('Could not create staff user.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (staffUser: User) => {
    setErrorMessage(null);
    setTogglingUserId(staffUser.id);

    try {
      const updatedStaff = await toggleStaffActiveStatus(staffUser.id);
      setStaffMembers((previousList) =>
        previousList.map((member) => (member.id === updatedStaff.id ? updatedStaff : member))
      );
    } catch (error: unknown) {
      if (error instanceof AxiosError) {
        const apiMessage = (error.response?.data as { message?: string } | undefined)?.message;
        setErrorMessage(apiMessage ?? 'Unable to update staff status.');
      }
    } finally {
      setTogglingUserId(null);
    }
  };

  return (
    <DashboardLayout pageTitle="Staff & Role Management">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Create Staff / CA Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4">
            <UserPlus className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Add Staff or CA</h2>
          </div>

          <form onSubmit={handleCreateStaff} className="mt-4 space-y-4">
            {feedbackMessage ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                {feedbackMessage}
              </div>
            ) : null}

            {errorMessage ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {errorMessage}
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Full Name *</label>
              <input
                type="text"
                required
                value={formState.name}
                onChange={(event) => setFormState({ ...formState, name: event.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="e.g. Priya Sharma"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Phone</label>
              <input
                type="tel"
                value={formState.phone}
                onChange={(event) => setFormState({ ...formState, phone: event.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="9876543210"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Email *</label>
              <input
                type="email"
                required
                value={formState.email}
                onChange={(event) => setFormState({ ...formState, email: event.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="priya@company.in"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Password *</label>
              <input
                type="password"
                required
                minLength={8}
                value={formState.password}
                onChange={(event) => setFormState({ ...formState, password: event.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                placeholder="Minimum 8 characters"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Role *</label>
              <select
                value={formState.role}
                onChange={(event) =>
                  setFormState({ ...formState, role: event.target.value as UserRole })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="staff">Staff (Billing & Assigned Menus)</option>
                <option value="ca">Chartered Accountant (CA)</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            {formState.role === 'staff' ? (
              <div>
                <p className="text-xs font-semibold text-slate-700 uppercase">Menu Permissions</p>
                <div className="mt-2 grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  {AVAILABLE_PERMISSIONS.map((permission) => (
                    <label key={permission.key} className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={formState.permissions.includes(permission.key)}
                        onChange={() => handlePermissionToggle(permission.key)}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>{permission.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
            >
              {isSubmitting ? 'Creating User...' : 'Create User Account'}
            </button>
          </form>
        </section>

        {/* Staff Directory Table */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h2 className="text-base font-semibold text-slate-900">Team Members</h2>
            <span className="text-xs font-medium text-slate-500">{staffMembers.length} total users</span>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Permissions</th>
                  <th className="px-5 py-3">Presence</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      Loading team members...
                    </td>
                  </tr>
                ) : (
                  staffMembers.map((member) => {
                    const isSelf = member.id === currentAdminUser?.id;

                    return (
                      <tr key={member.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-slate-900">{member.name}</p>
                          <p className="text-xs text-slate-500">
                            {member.email}
                            {member.phone ? ` • ${member.phone}` : ''}
                          </p>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 uppercase">
                            {member.role}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {(member.permissions ?? []).length === 0 ? (
                              <span className="text-xs text-slate-400">Role default</span>
                            ) : (
                              member.permissions.map((permission) => (
                                <span
                                  key={permission}
                                  className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700"
                                >
                                  {permission}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-col gap-0.5">
                            <span
                              className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${
                                member.is_online
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  member.is_online ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              />
                              <span>{member.is_online ? 'Online' : 'Offline'}</span>
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {formatLastSeen(member.last_seen_at)}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              member.is_active
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {member.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={isSelf || togglingUserId === member.id}
                            onClick={() => void handleToggleStatus(member)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                              member.is_active
                                ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{member.is_active ? 'Deactivate' : 'Activate'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
