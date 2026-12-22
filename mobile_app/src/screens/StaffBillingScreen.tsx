import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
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
import { createInvoiceOnline } from '../api/billingApi';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { PendingSyncBadge } from '../components/PendingSyncBadge';
import { ReceiptPreviewModal } from '../components/ReceiptPreviewModal';
import { findProductByBarcode } from '../database/offlineDatabase';
import { useAuth } from '../hooks/useAuth';
import { useOfflineSync } from '../hooks/useOfflineSync';
import type { LocalCustomer, LocalProduct, PendingBillRecord } from '../types';
import { calculateMobileBillTotals, type MobileCartLineInput } from '../utils/gstCalculator';
import type { ThermalReceiptPayload } from '../utils/thermalPrinter';
import { generateClientUuid } from '../utils/uuid';

export function StaffBillingScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout, refreshUserProfile } = useAuth();
  const { showAlert, showToast } = useDialog();
  const {
    isOnline,
    isSyncing,
    pendingSyncCount,
    isLowDiskSpace,
    freeDiskSpaceMb,
    products,
    customers,
    queueOfflineBill,
    syncPendingBillsNow,
    refreshMasterCache,
  } = useOfflineSync();

  const [selectedCustomer, setSelectedCustomer] = useState<LocalCustomer | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [cartLines, setCartLines] = useState<MobileCartLineInput[]>([]);
  const [paidAmountInput, setPaidAmountInput] = useState('0');
  const [isScannerVisible, setIsScannerVisible] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refreshUserProfile(), refreshMasterCache()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const [receiptModalState, setReceiptModalState] = useState<{
    visible: boolean;
    receipt: ThermalReceiptPayload | null;
    serverInvoiceId?: number;
    customerPhone?: string | null;
    isPendingSync?: boolean;
  }>({
    visible: false,
    receipt: null,
  });

  useEffect(() => {
    if (!selectedCustomer && customers.length > 0) {
      setSelectedCustomer(customers[0]);
    }
  }, [customers, selectedCustomer]);

  const matchingProducts = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    return products
      .filter(
        (product) =>
          normalized.length === 0 ||
          product.product_name.toLowerCase().includes(normalized) ||
          (product.barcode ?? '').toLowerCase().includes(normalized) ||
          (product.sku ?? '').toLowerCase().includes(normalized)
      )
      .slice(0, 12);
  }, [products, searchQuery]);

  const calculatedTotals = useMemo(
    () =>
      calculateMobileBillTotals(
        cartLines,
        user?.company?.state_code,
        selectedCustomer?.state_code
      ),
    [cartLines, user?.company?.state_code, selectedCustomer?.state_code]
  );

  const addProductToCart = (product: LocalProduct) => {
    setCartLines((previousLines) => {
      const existingIndex = previousLines.findIndex((line) => line.productId === product.id);

      if (existingIndex >= 0) {
        return previousLines.map((line, index) =>
          index === existingIndex ? { ...line, quantity: line.quantity + 1 } : line
        );
      }

      return [
        ...previousLines,
        {
          productId: product.id,
          productName: product.product_name,
          hsnSacCode: product.hsn_sac_code,
          quantity: 1,
          unitPrice: Number(product.selling_price),
          discountAmount: 0,
          gstPercent: Number(product.gst_percent),
        },
      ];
    });
  };

  const handleBarcodeScanned = async (barcodeValue: string) => {
    if (!user) {
      return;
    }

    const matchedProduct = await findProductByBarcode(user.company_id, barcodeValue);
    if (!matchedProduct) {
      void showAlert({
        title: 'Product Not Found',
        message: `No active product matches barcode "${barcodeValue}".`,
        variant: 'warning',
      });
      return;
    }

    addProductToCart(matchedProduct);
    showToast(`Added ${matchedProduct.product_name}`, 'success');
  };

  const handleSaveBill = async () => {
    if (!user || !selectedCustomer || calculatedTotals.lines.length === 0 || isSaving) {
      void showAlert({
        title: 'Incomplete Bill',
        message: 'Select a customer and add at least one item.',
        variant: 'warning',
      });
      return;
    }

    setIsSaving(true);
    const clientUuid = generateClientUuid();
    const invoiceDate = new Date().toISOString().slice(0, 10);
    const paidAmount = Math.max(0, Number(paidAmountInput) || 0);

    const requestPayload = {
      client_uuid: clientUuid,
      customer_id: selectedCustomer.id,
      invoice_date: invoiceDate,
      place_of_supply_state_code: selectedCustomer.state_code ?? undefined,
      paid_amount: paidAmount,
      items: calculatedTotals.lines.map((line) => ({
        product_id: line.product_id,
        quantity: line.quantity,
        unit_price: line.unit_price,
        discount_amount: line.discount_amount,
      })),
    };

    const queueLocally = async () => {
      const pendingRecord: PendingBillRecord = {
        client_uuid: clientUuid,
        company_id: user.company_id,
        customer_id: selectedCustomer.id,
        customer_name: selectedCustomer.name,
        customer_phone: selectedCustomer.phone,
        invoice_date: invoiceDate,
        place_of_supply_state_code: selectedCustomer.state_code,
        paid_amount: paidAmount,
        is_inter_state: calculatedTotals.isInterState ? 1 : 0,
        subtotal_amount: calculatedTotals.subtotalAmount.toFixed(2),
        discount_amount: calculatedTotals.discountAmount.toFixed(2),
        taxable_amount: calculatedTotals.taxableAmount.toFixed(2),
        cgst_amount: calculatedTotals.cgstAmount.toFixed(2),
        sgst_amount: calculatedTotals.sgstAmount.toFixed(2),
        igst_amount: calculatedTotals.igstAmount.toFixed(2),
        total_tax_amount: calculatedTotals.totalTaxAmount.toFixed(2),
        total_amount: calculatedTotals.totalAmount.toFixed(2),
        items_json: JSON.stringify(calculatedTotals.lines),
        created_at: new Date().toISOString(),
      };

      await queueOfflineBill(pendingRecord);

      setReceiptModalState({
        visible: true,
        isPendingSync: true,
        customerPhone: selectedCustomer.phone,
        receipt: {
          company: user.company,
          invoiceNumber: `OFFLINE-${clientUuid.slice(0, 8).toUpperCase()}`,
          invoiceDate,
          customerName: selectedCustomer.name,
          isInterState: calculatedTotals.isInterState,
          taxableAmount: pendingRecord.taxable_amount,
          cgstAmount: pendingRecord.cgst_amount,
          sgstAmount: pendingRecord.sgst_amount,
          igstAmount: pendingRecord.igst_amount,
          totalAmount: pendingRecord.total_amount,
          paidAmount: paidAmount.toFixed(2),
          items: calculatedTotals.lines,
        },
      });
    };

    try {
      if (!isOnline) {
        await queueLocally();
      } else {
        const createdInvoice = await createInvoiceOnline(requestPayload);

        setReceiptModalState({
          visible: true,
          serverInvoiceId: createdInvoice.id,
          isPendingSync: false,
          customerPhone: selectedCustomer.phone,
          receipt: {
            company: user.company,
            invoiceNumber: createdInvoice.invoice_number,
            invoiceDate: createdInvoice.invoice_date.slice(0, 10),
            customerName: selectedCustomer.name,
            isInterState: Boolean(createdInvoice.is_inter_state),
            taxableAmount: createdInvoice.taxable_amount ?? calculatedTotals.taxableAmount.toFixed(2),
            cgstAmount: createdInvoice.cgst_amount ?? calculatedTotals.cgstAmount.toFixed(2),
            sgstAmount: createdInvoice.sgst_amount ?? calculatedTotals.sgstAmount.toFixed(2),
            igstAmount: createdInvoice.igst_amount ?? calculatedTotals.igstAmount.toFixed(2),
            totalAmount: createdInvoice.total_amount,
            paidAmount: createdInvoice.paid_amount,
            items: calculatedTotals.lines,
          },
        });
      }

      setCartLines([]);
      setPaidAmountInput('0');
    } catch {
      await queueLocally();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <View>
          <Text style={styles.headerTitle}>Mobile POS Billing</Text>
          <Text style={styles.headerSubtitle}>{user?.name}</Text>
        </View>
        <View style={styles.headerActions}>
          <PendingSyncBadge
            pendingCount={pendingSyncCount}
            isOnline={isOnline}
            isSyncing={isSyncing}
            onSyncPress={() => void syncPendingBillsNow()}
          />
          <TouchableOpacity onPress={() => void logout()} style={styles.logoutButton}>
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.body}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={() => void handleRefresh()} />
        }
      >
        {isLowDiskSpace ? (
          <View style={styles.diskBanner}>
            <Text style={styles.diskText}>
              Warning: Free storage ({freeDiskSpaceMb ?? '<500'} MB) is below 500 MB.
            </Text>
          </View>
        ) : null}

        {/* Customer Selector Pills */}
        <Text style={styles.sectionLabel}>Customer</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.customerScroll}>
          {customers.map((customer) => {
            const isSelected = selectedCustomer?.id === customer.id;
            return (
              <TouchableOpacity
                key={customer.id}
                onPress={() => setSelectedCustomer(customer)}
                style={[styles.customerChip, isSelected ? styles.customerChipActive : null]}
              >
                <Text
                  style={[
                    styles.customerChipText,
                    isSelected ? styles.customerChipTextActive : null,
                  ]}
                >
                  {customer.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Product Search & Barcode Scan */}
        <View style={styles.searchRow}>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search item, barcode, or SKU..."
            style={styles.searchInput}
          />
          <TouchableOpacity onPress={() => setIsScannerVisible(true)} style={styles.scanButton}>
            <Text style={styles.scanButtonText}>Scan</Text>
          </TouchableOpacity>
        </View>

        <FlatList
          data={matchingProducts}
          scrollEnabled={false}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <TouchableOpacity onPress={() => addProductToCart(item)} style={styles.productRow}>
              <View>
                <Text style={styles.productName}>{item.product_name}</Text>
                <Text style={styles.productMeta}>
                  Stock: {item.stock_quantity} {item.unit} • GST {item.gst_percent}%
                </Text>
              </View>
              <Text style={styles.productPrice}>+ INR {item.selling_price}</Text>
            </TouchableOpacity>
          )}
        />

        {/* Cart Summary */}
        <View style={styles.cartBox}>
          <Text style={styles.sectionLabel}>Bill Items ({calculatedTotals.lines.length})</Text>
          {calculatedTotals.lines.map((line, index) => (
            <View key={`${line.product_id}-${index}`} style={styles.cartRow}>
              <View style={styles.cartItemInfo}>
                <Text style={styles.cartItemName}>{line.product_name}</Text>
                <Text style={styles.cartItemMeta}>
                  {line.quantity} x INR {line.unit_price.toFixed(2)} (GST {line.gst_percent}%)
                </Text>
              </View>
              <TouchableOpacity
                onPress={() =>
                  setCartLines((previous) =>
                    previous.filter((_, itemIndex) => itemIndex !== index)
                  )
                }
              >
                <Text style={styles.removeText}>Remove</Text>
              </TouchableOpacity>
            </View>
          ))}

          <View style={styles.totalsDivider} />
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>
              {calculatedTotals.isInterState ? 'IGST' : 'CGST + SGST'}
            </Text>
            <Text style={styles.totalValue}>INR {calculatedTotals.totalTaxAmount.toFixed(2)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.grandTotalLabel}>Grand Total</Text>
            <Text style={styles.grandTotalValue}>
              INR {calculatedTotals.totalAmount.toFixed(2)}
            </Text>
          </View>

          <Text style={styles.paidLabel}>Paid Amount (INR)</Text>
          <TextInput
            value={paidAmountInput}
            onChangeText={setPaidAmountInput}
            keyboardType="decimal-pad"
            style={styles.paidInput}
          />

          <TouchableOpacity
            onPress={() => void handleSaveBill()}
            disabled={isSaving || calculatedTotals.lines.length === 0}
            style={[
              styles.saveButton,
              calculatedTotals.lines.length === 0 ? styles.saveButtonDisabled : null,
            ]}
          >
            <Text style={styles.saveButtonText}>
              {isSaving ? 'Saving...' : 'Save Bill & Print Receipt'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <BarcodeScannerModal
        visible={isScannerVisible}
        onClose={() => setIsScannerVisible(false)}
        onBarcodeScanned={(barcode) => void handleBarcodeScanned(barcode)}
      />

      <ReceiptPreviewModal
        visible={receiptModalState.visible}
        receipt={receiptModalState.receipt}
        serverInvoiceId={receiptModalState.serverInvoiceId}
        customerPhone={receiptModalState.customerPhone}
        isPendingSync={receiptModalState.isPendingSync}
        onClose={() => setReceiptModalState({ visible: false, receipt: null })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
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
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoutButton: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  logoutText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  body: {
    flex: 1,
    padding: 16,
  },
  diskBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#F87171',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  diskText: {
    color: '#991B1B',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  customerScroll: {
    marginBottom: 14,
  },
  customerChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
  },
  customerChipActive: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  customerChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  customerChipTextActive: {
    color: '#FFFFFF',
  },
  searchRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  scanButton: {
    backgroundColor: '#0F172A',
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  scanButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  productRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  productName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  productMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  productPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4F46E5',
  },
  cartBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginTop: 10,
    marginBottom: 32,
  },
  cartRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  cartItemInfo: {
    flex: 1,
  },
  cartItemName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  cartItemMeta: {
    fontSize: 12,
    color: '#64748B',
  },
  removeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },
  totalsDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 10,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  totalLabel: {
    fontSize: 13,
    color: '#475569',
  },
  totalValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  grandTotalLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  grandTotalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#4F46E5',
  },
  paidLabel: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  paidInput: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '700',
  },
  saveButton: {
    marginTop: 14,
    backgroundColor: '#4F46E5',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
