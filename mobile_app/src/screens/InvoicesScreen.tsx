import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchInvoices } from '../api/dashboardApi';
import { PendingSyncBadge } from '../components/PendingSyncBadge';
import { ReceiptPreviewModal } from '../components/ReceiptPreviewModal';
import { useAuth } from '../hooks/useAuth';
import { useOfflineSync } from '../hooks/useOfflineSync';
import type { BillLineItem, InvoiceRecord } from '../types';
import type { ThermalReceiptPayload } from '../utils/thermalPrinter';

export function InvoicesScreen() {
  const insets = useSafeAreaInsets();
  const { user, refreshUserProfile } = useAuth();
  const { isOnline, isSyncing, pendingSyncCount, syncPendingBillsNow } = useOfflineSync();

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedPreview, setSelectedPreview] = useState<{
    visible: boolean;
    receipt: ThermalReceiptPayload | null;
    serverInvoiceId?: number;
    customerPhone?: string | null;
  }>({
    visible: false,
    receipt: null,
  });

  const loadInvoices = useCallback(async () => {
    if (!isOnline) {
      return;
    }

    setIsRefreshing(true);
    try {
      const [invoiceList] = await Promise.all([fetchInvoices(), refreshUserProfile()]);
      setInvoices(invoiceList);
    } finally {
      setIsRefreshing(false);
    }
  }, [isOnline, refreshUserProfile]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const filteredInvoices = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();

    return invoices.filter(
      (invoice) =>
        normalized.length === 0 ||
        invoice.invoice_number.toLowerCase().includes(normalized) ||
        (invoice.customer?.name ?? '').toLowerCase().includes(normalized)
    );
  }, [invoices, searchQuery]);

  const openInvoiceReceipt = (invoice: InvoiceRecord) => {
    const lineItems: BillLineItem[] = (invoice.items ?? []).map((item) => ({
      product_id: item.product_id,
      product_name: item.product_name,
      hsn_sac_code: item.hsn_sac_code,
      quantity: Number(item.quantity),
      unit_price: Number(item.unit_price),
      discount_amount: Number(item.discount_amount),
      gst_percent: Number(item.gst_percent),
      taxable_amount: Number(item.taxable_amount),
      cgst_amount: Number(item.cgst_amount),
      sgst_amount: Number(item.sgst_amount),
      igst_amount: Number(item.igst_amount),
      line_total: Number(item.line_total),
    }));

    setSelectedPreview({
      visible: true,
      serverInvoiceId: invoice.id,
      customerPhone: invoice.customer?.phone ?? null,
      receipt: {
        company: user?.company,
        invoiceNumber: invoice.invoice_number,
        invoiceDate: invoice.invoice_date.slice(0, 10),
        customerName: invoice.customer?.name ?? 'Customer',
        isInterState: Boolean(invoice.is_inter_state),
        taxableAmount: invoice.taxable_amount ?? '0.00',
        cgstAmount: invoice.cgst_amount ?? '0.00',
        sgstAmount: invoice.sgst_amount ?? '0.00',
        igstAmount: invoice.igst_amount ?? '0.00',
        totalAmount: invoice.total_amount,
        paidAmount: invoice.paid_amount,
        items: lineItems,
      },
    });
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Text style={styles.title}>Sales Invoices</Text>
        <PendingSyncBadge
          pendingCount={pendingSyncCount}
          isOnline={isOnline}
          isSyncing={isSyncing}
          onSyncPress={() => void syncPendingBillsNow()}
        />
      </View>

      <TextInput
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search by invoice number or customer..."
        style={styles.searchInput}
      />

      <FlatList
        data={filteredInvoices}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={() => void loadInvoices()} />
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            {isOnline ? 'No invoices found.' : 'Connect online to load server invoices.'}
          </Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => openInvoiceReceipt(item)} style={styles.card}>
            <View style={styles.leftCol}>
              <Text style={styles.invoiceNumber}>{item.invoice_number}</Text>
              <Text style={styles.customerName}>{item.customer?.name ?? 'Walk-in Customer'}</Text>
              <Text style={styles.dateText}>{item.invoice_date.slice(0, 10)}</Text>
            </View>
            <View style={styles.rightCol}>
              <Text style={styles.totalAmount}>INR {item.total_amount}</Text>
              <Text style={styles.statusPill}>{item.status.replace('_', ' ')}</Text>
              <Text style={styles.tapHint}>Print / WhatsApp PDF</Text>
            </View>
          </TouchableOpacity>
        )}
      />

      <ReceiptPreviewModal
        visible={selectedPreview.visible}
        receipt={selectedPreview.receipt}
        serverInvoiceId={selectedPreview.serverInvoiceId}
        customerPhone={selectedPreview.customerPhone}
        onClose={() => setSelectedPreview({ visible: false, receipt: null })}
      />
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
  title: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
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
  emptyText: { textAlign: 'center', color: '#64748B', marginTop: 32, fontSize: 14 },
  card: {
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
  leftCol: { flex: 1 },
  invoiceNumber: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  customerName: { fontSize: 13, color: '#334155', marginTop: 2 },
  dateText: { fontSize: 12, color: '#64748B', marginTop: 2 },
  rightCol: { alignItems: 'flex-end', gap: 4 },
  totalAmount: { fontSize: 15, fontWeight: '800', color: '#4F46E5' },
  statusPill: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    backgroundColor: '#EEF2FF',
    color: '#4338CA',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  tapHint: { fontSize: 11, fontWeight: '600', color: '#059669' },
});
