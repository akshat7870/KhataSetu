import { useMemo, useState } from 'react';
import {
  FlatList,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDialog } from '../hooks/useDialog';
import { AxiosError } from 'axios';
import { createCustomer } from '../api/customerApi';
import { PendingSyncBadge } from '../components/PendingSyncBadge';
import { useAuth } from '../hooks/useAuth';
import { useOfflineSync } from '../hooks/useOfflineSync';

export function StaffCollectionScreen() {
  const insets = useSafeAreaInsets();
  const { hasPermission, refreshUserProfile } = useAuth();
  const { showAlert, showToast } = useDialog();
  const {
    isOnline,
    isSyncing,
    pendingSyncCount,
    customers,
    pendingBills,
    syncPendingBillsNow,
    refreshMasterCache,
  } = useOfflineSync();

  const canManageCustomers = hasPermission('customers.manage');

  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [gstinInput, setGstinInput] = useState('');
  const [stateCodeInput, setStateCodeInput] = useState('27');
  const [openingBalanceInput, setOpeningBalanceInput] = useState('0');

  const filteredCustomers = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    return customers.filter(
      (customer) =>
        normalized.length === 0 ||
        customer.name.toLowerCase().includes(normalized) ||
        (customer.phone ?? '').toLowerCase().includes(normalized)
    );
  }, [customers, searchQuery]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refreshUserProfile(), refreshMasterCache()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSaveCustomer = async () => {
    if (!isOnline) {
      void showAlert({
        title: 'Offline',
        message: 'Connect to the internet to add a new customer.',
        variant: 'warning',
      });
      return;
    }

    if (!nameInput.trim()) {
      void showAlert({
        title: 'Required Field',
        message: 'Customer name is required.',
        variant: 'warning',
      });
      return;
    }

    setIsSaving(true);
    try {
      await createCustomer({
        name: nameInput.trim(),
        phone: phoneInput.trim() || undefined,
        email: emailInput.trim() || undefined,
        gstin: gstinInput.trim() || undefined,
        state_code: stateCodeInput.trim() || undefined,
        opening_balance: Number(openingBalanceInput) || 0,
        is_active: true,
      });

      setNameInput('');
      setPhoneInput('');
      setEmailInput('');
      setGstinInput('');
      setStateCodeInput('27');
      setOpeningBalanceInput('0');
      setIsAddModalOpen(false);
      await refreshMasterCache();
      showToast('Customer added successfully.', 'success');
    } catch (error: unknown) {
      if (error instanceof AxiosError) {
        const message = (error.response?.data as { message?: string } | undefined)?.message;
        void showAlert({
          title: 'Save Failed',
          message: message ?? 'Could not create customer.',
          variant: 'error',
        });
      } else {
        void showAlert({
          title: 'Save Failed',
          message: 'Could not create customer.',
          variant: 'error',
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const sendPaymentReminder = (customerName: string, phone: string | null, balance: string) => {
    const digits = (phone ?? '').replace(/\D/g, '');
    const formattedPhone = digits.length === 10 ? `91${digits}` : digits;
    const reminderText = `Hello ${customerName}, gentle reminder for pending balance of INR ${balance}. Thank you.`;
    const url = formattedPhone
      ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(reminderText)}`
      : `https://wa.me/?text=${encodeURIComponent(reminderText)}`;

    void Linking.openURL(url);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Text style={styles.title}>Collection & Customers</Text>
        <View style={styles.headerActions}>
          <PendingSyncBadge
            pendingCount={pendingSyncCount}
            isOnline={isOnline}
            isSyncing={isSyncing}
            onSyncPress={() => void syncPendingBillsNow()}
          />
          {canManageCustomers ? (
            <TouchableOpacity onPress={() => setIsAddModalOpen(true)} style={styles.addButton}>
              <Text style={styles.addButtonText}>+ Add</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {pendingBills.length > 0 ? (
        <View style={styles.pendingBanner}>
          <Text style={styles.pendingTitle}>
            Offline Bills Waiting to Sync ({pendingBills.length})
          </Text>
          {pendingBills.map((bill) => (
            <Text key={bill.client_uuid} style={styles.pendingItem}>
              • {bill.customer_name} — INR {bill.total_amount}
            </Text>
          ))}
        </View>
      ) : null}

      <TextInput
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search customer by name or phone..."
        style={styles.searchInput}
      />

      <FlatList
        data={filteredCustomers}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={() => void handleRefresh()} />
        }
        renderItem={({ item }) => {
          const hasDue = Number(item.current_balance) > 0;
          return (
            <View style={styles.customerCard}>
              <View>
                <Text style={styles.customerName}>{item.name}</Text>
                <Text style={styles.customerPhone}>{item.phone ?? 'No phone'}</Text>
              </View>
              <View style={styles.rightColumn}>
                <Text style={[styles.balanceText, hasDue ? styles.dueText : styles.settledText]}>
                  INR {item.current_balance}
                </Text>
                {hasDue ? (
                  <TouchableOpacity
                    onPress={() =>
                      sendPaymentReminder(item.name, item.phone, item.current_balance)
                    }
                    style={styles.remindButton}
                  >
                    <Text style={styles.remindText}>WhatsApp</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          );
        }}
      />

      <Modal visible={isAddModalOpen} animationType="slide" onRequestClose={() => setIsAddModalOpen(false)}>
        <View style={styles.modalContainer}>
          <View style={[styles.modalHeader, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
            <Text style={styles.modalTitle}>Add Customer</Text>
            <TouchableOpacity onPress={() => setIsAddModalOpen(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody}>
            <Text style={styles.fieldLabel}>Customer Name *</Text>
            <TextInput value={nameInput} onChangeText={setNameInput} style={styles.fieldInput} />

            <Text style={styles.fieldLabel}>Phone</Text>
            <TextInput
              value={phoneInput}
              onChangeText={setPhoneInput}
              keyboardType="phone-pad"
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>Email</Text>
            <TextInput
              value={emailInput}
              onChangeText={setEmailInput}
              autoCapitalize="none"
              keyboardType="email-address"
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>GSTIN (15 chars)</Text>
            <TextInput
              value={gstinInput}
              onChangeText={setGstinInput}
              autoCapitalize="characters"
              maxLength={15}
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>State Code (2 digits, e.g. 27)</Text>
            <TextInput
              value={stateCodeInput}
              onChangeText={setStateCodeInput}
              maxLength={2}
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>Opening Balance (INR)</Text>
            <TextInput
              value={openingBalanceInput}
              onChangeText={setOpeningBalanceInput}
              keyboardType="decimal-pad"
              style={styles.fieldInput}
            />

            <TouchableOpacity
              onPress={() => void handleSaveCustomer()}
              disabled={isSaving}
              style={[styles.saveButton, isSaving ? styles.saveButtonDisabled : null]}
            >
              <Text style={styles.saveButtonText}>
                {isSaving ? 'Saving...' : 'Save Customer'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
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
  title: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  pendingBanner: {
    margin: 16,
    marginBottom: 4,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FB923C',
    borderRadius: 12,
    padding: 12,
  },
  pendingTitle: { fontSize: 13, fontWeight: '700', color: '#9A3412', marginBottom: 4 },
  pendingItem: { fontSize: 12, color: '#C2410C' },
  searchInput: {
    margin: 16,
    marginBottom: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  listContent: { paddingHorizontal: 16, paddingBottom: 24 },
  customerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  customerName: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  customerPhone: { fontSize: 12, color: '#64748B', marginTop: 2 },
  rightColumn: { alignItems: 'flex-end', gap: 6 },
  balanceText: { fontSize: 14, fontWeight: '800' },
  dueText: { color: '#B45309' },
  settledText: { color: '#047857' },
  remindButton: {
    backgroundColor: '#059669',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  remindText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  modalContainer: { flex: 1, backgroundColor: '#F8FAFC' },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    paddingHorizontal: 18,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  cancelText: { fontSize: 14, fontWeight: '600', color: '#64748B' },
  modalBody: { flex: 1, padding: 18 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 },
  fieldInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 12,
  },
  saveButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 32,
  },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
