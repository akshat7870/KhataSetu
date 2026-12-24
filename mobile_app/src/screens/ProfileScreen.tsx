import { useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AxiosError } from 'axios';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { updateUserPresence, updateUserProfile } from '../api/authApi';
import { useAuth } from '../hooks/useAuth';
import { useDialog } from '../hooks/useDialog';
import { useOfflineSync } from '../hooks/useOfflineSync';

export function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout, refreshUserProfile, updateCurrentUserState } = useAuth();
  const { showAlert, showToast } = useDialog();
  const { isOnline } = useOfflineSync();

  const [nameInput, setNameInput] = useState(user?.name ?? '');
  const [emailInput, setEmailInput] = useState(user?.email ?? '');
  const [phoneInput, setPhoneInput] = useState(user?.phone ?? '');
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isTogglingDuty, setIsTogglingDuty] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    setNameInput(user?.name ?? '');
    setEmailInput(user?.email ?? '');
    setPhoneInput(user?.phone ?? '');
  }, [user]);

  const isChangingEmail =
    emailInput.trim().toLowerCase() !== (user?.email ?? '').trim().toLowerCase();
  const requiresCurrentPassword = isChangingEmail || newPasswordInput.length > 0;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshUserProfile();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleToggleDutyStatus = async () => {
    if (!user) {
      return;
    }

    if (!isOnline) {
      void showAlert({
        title: 'Offline',
        message: 'Connect to the internet to update your On Duty / Off Duty status.',
        variant: 'warning',
      });
      return;
    }

    setIsTogglingDuty(true);
    try {
      const nextOnlineState = !user.is_online;
      const updatedUser = await updateUserPresence(nextOnlineState);
      updateCurrentUserState(updatedUser);
      showToast(
        nextOnlineState ? 'Marked Online (On Duty).' : 'Marked Offline (Off Duty).',
        'success'
      );
    } catch {
      showToast('Unable to update duty status.', 'error');
    } finally {
      setIsTogglingDuty(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!isOnline) {
      void showAlert({
        title: 'Offline',
        message: 'Connect to the internet to update your profile.',
        variant: 'warning',
      });
      return;
    }

    if (!nameInput.trim()) {
      void showAlert({
        title: 'Required Field',
        message: 'Full name is required.',
        variant: 'warning',
      });
      return;
    }

    if (!emailInput.trim()) {
      void showAlert({
        title: 'Required Field',
        message: 'Login email ID is required.',
        variant: 'warning',
      });
      return;
    }

    if (requiresCurrentPassword && !currentPasswordInput) {
      void showAlert({
        title: 'Password Required',
        message: 'Enter your current password to change your email ID or password.',
        variant: 'warning',
      });
      return;
    }

    if (newPasswordInput && newPasswordInput.length < 8) {
      void showAlert({
        title: 'Weak Password',
        message: 'New password must be at least 8 characters long.',
        variant: 'warning',
      });
      return;
    }

    setIsSavingProfile(true);
    try {
      const updatedUser = await updateUserProfile({
        name: nameInput.trim(),
        email: isChangingEmail ? emailInput.trim() : undefined,
        phone: phoneInput.trim() || undefined,
        current_password: requiresCurrentPassword ? currentPasswordInput : undefined,
        new_password: newPasswordInput || undefined,
      });

      updateCurrentUserState(updatedUser);
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      showToast('Profile updated successfully.', 'success');
    } catch (error: unknown) {
      if (error instanceof AxiosError) {
        const message = (error.response?.data as { message?: string } | undefined)?.message;
        void showAlert({
          title: 'Update Failed',
          message: message ?? 'Could not update profile.',
          variant: 'error',
        });
      } else {
        void showAlert({
          title: 'Update Failed',
          message: 'Could not update profile.',
          variant: 'error',
        });
      }
    } finally {
      setIsSavingProfile(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Text style={styles.headerTitle}>My Profile</Text>
        <TouchableOpacity onPress={() => void logout()} style={styles.logoutButton}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={() => void handleRefresh()} />
        }
      >
        <View style={styles.statusCard}>
          <View style={styles.identityRow}>
            <View style={styles.avatar}>
              <Ionicons name="person-circle-outline" size={34} color="#4F46E5" />
            </View>
            <View style={styles.identityInfo}>
              <Text style={styles.userName}>{user?.name}</Text>
              <Text style={styles.userEmail}>{user?.email}</Text>
              <Text style={styles.roleBadge}>{(user?.role ?? 'staff').toUpperCase()}</Text>
            </View>
          </View>

          <TouchableOpacity
            disabled={isTogglingDuty}
            onPress={() => void handleToggleDutyStatus()}
            style={[
              styles.dutyButton,
              user?.is_online ? styles.dutyOnline : styles.dutyOffline,
              isTogglingDuty ? styles.disabledButton : null,
            ]}
          >
            <View
              style={[
                styles.dutyDot,
                user?.is_online ? styles.dutyDotOnline : styles.dutyDotOffline,
              ]}
            />
            <Text
              style={[
                styles.dutyButtonText,
                user?.is_online ? styles.dutyTextOnline : styles.dutyTextOffline,
              ]}
            >
              {user?.is_online ? 'Online (On Duty)' : 'Offline (Off Duty)'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>Personal Details</Text>
          <Text style={styles.sectionHint}>
            Role and permissions are controlled by your company Admin.
          </Text>

          <Text style={styles.fieldLabel}>Full Name *</Text>
          <TextInput
            value={nameInput}
            onChangeText={setNameInput}
            style={styles.fieldInput}
            placeholder="Your full name"
          />

          <Text style={styles.fieldLabel}>Login Email (ID) *</Text>
          <TextInput
            value={emailInput}
            onChangeText={setEmailInput}
            autoCapitalize="none"
            keyboardType="email-address"
            style={styles.fieldInput}
            placeholder="you@company.com"
          />

          <Text style={styles.fieldLabel}>Phone</Text>
          <TextInput
            value={phoneInput}
            onChangeText={setPhoneInput}
            keyboardType="phone-pad"
            style={styles.fieldInput}
            placeholder="10-digit mobile number"
          />

          <View style={styles.divider} />

          <Text style={styles.sectionTitle}>Security (Email / Password)</Text>

          <Text style={styles.fieldLabel}>
            Current Password {requiresCurrentPassword ? '*' : ''}
          </Text>
          <TextInput
            value={currentPasswordInput}
            onChangeText={setCurrentPasswordInput}
            secureTextEntry
            style={styles.fieldInput}
            placeholder="Required to change email or password"
          />

          <Text style={styles.fieldLabel}>New Password</Text>
          <TextInput
            value={newPasswordInput}
            onChangeText={setNewPasswordInput}
            secureTextEntry
            style={styles.fieldInput}
            placeholder="Minimum 8 characters"
          />

          <TouchableOpacity
            onPress={() => void handleSaveProfile()}
            disabled={isSavingProfile}
            style={[styles.saveButton, isSavingProfile ? styles.disabledButton : null]}
          >
            <Text style={styles.saveButtonText}>
              {isSavingProfile ? 'Saving...' : 'Save Changes'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  logoutButton: {
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  logoutText: { fontSize: 12, fontWeight: '700', color: '#B91C1C' },
  body: { flex: 1 },
  bodyContent: { padding: 16, paddingBottom: 32, gap: 14 },
  statusCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 14,
  },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityInfo: { flex: 1 },
  userName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  userEmail: { fontSize: 12, color: '#64748B', marginTop: 2 },
  roleBadge: {
    marginTop: 5,
    alignSelf: 'flex-start',
    backgroundColor: '#EEF2FF',
    color: '#4338CA',
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  dutyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 10,
  },
  dutyOnline: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  dutyOffline: { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' },
  dutyDot: { width: 9, height: 9, borderRadius: 5 },
  dutyDotOnline: { backgroundColor: '#10B981' },
  dutyDotOffline: { backgroundColor: '#64748B' },
  dutyButtonText: { fontSize: 13, fontWeight: '700' },
  dutyTextOnline: { color: '#047857' },
  dutyTextOffline: { color: '#475569' },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  sectionHint: { fontSize: 12, color: '#64748B', marginTop: 2, marginBottom: 14 },
  divider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 14 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4, marginTop: 6 },
  fieldInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  saveButton: {
    marginTop: 18,
    backgroundColor: '#4F46E5',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  disabledButton: { opacity: 0.6 },
  saveButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
