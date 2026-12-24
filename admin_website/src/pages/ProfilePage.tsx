import { useEffect, useState, type FormEvent } from 'react';
import { AxiosError } from 'axios';
import { Save, UserCircle } from 'lucide-react';
import { updateUserPresence, updateUserProfile } from '../api/authApi';
import { DashboardLayout } from '../components/DashboardLayout';
import { useAuth } from '../hooks/useAuth';
import { useDialog } from '../hooks/useDialog';

export function ProfilePage() {
  const { user, updateCurrentUserState } = useAuth();
  const { showToast } = useDialog();

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isTogglingPresence, setIsTogglingPresence] = useState(false);

  useEffect(() => {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setPhone(user?.phone ?? '');
  }, [user]);

  const isChangingEmail =
    email.trim().toLowerCase() !== (user?.email ?? '').trim().toLowerCase();
  const requiresCurrentPassword = isChangingEmail || newPassword.length > 0;

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (requiresCurrentPassword && !currentPassword) {
      showToast('Enter your current password to change email ID or password.', 'warning');
      return;
    }

    setIsSavingProfile(true);

    try {
      const updated = await updateUserProfile({
        name: name.trim(),
        email: isChangingEmail ? email.trim() : undefined,
        phone: phone.trim() || undefined,
        current_password: requiresCurrentPassword ? currentPassword : undefined,
        new_password: newPassword || undefined,
      });

      updateCurrentUserState(updated);
      setCurrentPassword('');
      setNewPassword('');
      showToast('Profile updated successfully.', 'success');
    } catch (error: unknown) {
      if (error instanceof AxiosError) {
        const message = (error.response?.data as { message?: string } | undefined)?.message;
        showToast(message ?? 'Could not update profile.', 'error');
      } else {
        showToast('Could not update profile.', 'error');
      }
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleToggleDutyStatus = async () => {
    if (!user) {
      return;
    }

    setIsTogglingPresence(true);
    try {
      const nextStatus = !user.is_online;
      const updated = await updateUserPresence(nextStatus);
      updateCurrentUserState(updated);
      showToast(
        nextStatus ? 'You are now marked Online (On Duty).' : 'You are now marked Offline (Off Duty).',
        'success'
      );
    } catch {
      showToast('Unable to update duty status.', 'error');
    } finally {
      setIsTogglingPresence(false);
    }
  };

  return (
    <DashboardLayout pageTitle="My Profile & Duty Status">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Duty Status Card */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <UserCircle className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">{user?.name}</h2>
              <p className="text-xs text-slate-500">
                {user?.email} • Role: <span className="font-semibold uppercase">{user?.role}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isTogglingPresence}
            onClick={() => void handleToggleDutyStatus()}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
              user?.is_online
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                user?.is_online ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            <span>{user?.is_online ? 'Online (On Duty)' : 'Offline (Off Duty)'}</span>
          </button>
        </section>

        {/* Edit Profile Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="text-base font-semibold text-slate-900">Edit Personal Details</h3>
          <p className="mt-1 text-xs text-slate-500">
            Role and permissions are managed by your company Admin.
          </p>

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">
                Login Email (ID)
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">
                  Current Password {requiresCurrentPassword ? '*' : ''}
                </label>
                <input
                  type="password"
                  required={requiresCurrentPassword}
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  placeholder="Required to change email or password"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">
                  New Password
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="Min 8 characters"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isSavingProfile}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{isSavingProfile ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </DashboardLayout>
  );
}
