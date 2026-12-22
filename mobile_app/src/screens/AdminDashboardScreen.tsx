import { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchFinancialSummary, fetchInvoices } from '../api/dashboardApi';
import { PendingSyncBadge } from '../components/PendingSyncBadge';
import { useAuth } from '../hooks/useAuth';
import { useOfflineSync } from '../hooks/useOfflineSync';
import type { FinancialSummary } from '../types';

export function AdminDashboardScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const {
    isOnline,
    isSyncing,
    pendingSyncCount,
    isLowDiskSpace,
    freeDiskSpaceMb,
    products,
    customers,
    syncPendingBillsNow,
    refreshMasterCache,
  } = useOfflineSync();

  const [financialSummary, setFinancialSummary] = useState<FinancialSummary | null>(null);
  const [todaysSales, setTodaysSales] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const loadBusinessMetrics = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await refreshMasterCache();

      if (isOnline) {
        const [summary, invoices] = await Promise.all([
          fetchFinancialSummary(),
          fetchInvoices(),
        ]);

        setFinancialSummary(summary);
        const todayDate = new Date().toISOString().slice(0, 10);
        const todayTotal = invoices
          .filter(
            (invoice) =>
              invoice.invoice_date.slice(0, 10) === todayDate && invoice.status !== 'cancelled'
          )
          .reduce((accumulator, invoice) => accumulator + Number(invoice.total_amount), 0);

        setTodaysSales(todayTotal);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [isOnline, refreshMasterCache]);

  useEffect(() => {
    void loadBusinessMetrics();
  }, [loadBusinessMetrics]);

  const pendingReceivables = customers.reduce((accumulator, customer) => {
    const balance = Number(customer.current_balance);
    return balance > 0 ? accumulator + balance : accumulator;
  }, 0);

  const lowStockProducts = products.filter(
    (product) => Number(product.stock_quantity) <= Number(product.low_stock_threshold)
  );

  const expiringProducts = products.filter((product) => {
    if (!product.expiry_date) {
      return false;
    }

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + 30);
    return new Date(product.expiry_date) <= cutoff;
  });

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={isRefreshing} onRefresh={() => void loadBusinessMetrics()} />
      }
    >
      <View style={[styles.topHeader, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <View>
          <Text style={styles.companyName}>{user?.company?.name ?? 'Khata Setu'}</Text>
          <Text style={styles.roleSubtitle}>Live Business Dashboard • {user?.name}</Text>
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

      {isLowDiskSpace ? (
        <View style={styles.diskWarningBanner}>
          <Text style={styles.diskWarningText}>
            Low Device Storage: Only {freeDiskSpaceMb ?? '<500'} MB free. Free up space above 500 MB to keep offline billing safe.
          </Text>
        </View>
      ) : null}

      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Today&apos;s Sales</Text>
          <Text style={styles.kpiValue}>INR {todaysSales.toFixed(2)}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Bank Balance</Text>
          <Text style={[styles.kpiValue, styles.emeraldText]}>
            INR {financialSummary?.bank_balance ?? user?.company?.bank_balance ?? '0.00'}
          </Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Cash Balance</Text>
          <Text style={styles.kpiValue}>
            INR {financialSummary?.cash_balance ?? user?.company?.cash_balance ?? '0.00'}
          </Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Pending Receivables</Text>
          <Text style={[styles.kpiValue, styles.amberText]}>
            INR {pendingReceivables.toFixed(2)}
          </Text>
        </View>
      </View>

      <View style={styles.alertCard}>
        <Text style={styles.sectionTitle}>Low-Stock Alerts ({lowStockProducts.length})</Text>
        {lowStockProducts.length === 0 ? (
          <Text style={styles.emptyText}>All items are well stocked.</Text>
        ) : (
          lowStockProducts.slice(0, 5).map((item) => (
            <View key={item.id} style={styles.alertRow}>
              <Text style={styles.alertName}>{item.product_name}</Text>
              <Text style={styles.amberBadge}>
                {item.stock_quantity} {item.unit}
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.alertCard}>
        <Text style={styles.sectionTitle}>Expiry Alerts ({expiringProducts.length})</Text>
        {expiringProducts.length === 0 ? (
          <Text style={styles.emptyText}>No batches expiring in the next 30 days.</Text>
        ) : (
          expiringProducts.slice(0, 5).map((item) => (
            <View key={item.id} style={styles.alertRow}>
              <Text style={styles.alertName}>{item.product_name}</Text>
              <Text style={styles.roseBadge}>{item.expiry_date?.slice(0, 10)}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topHeader: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  companyName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  roleSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoutButton: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  logoutText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  diskWarningBanner: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: '#FEF2F2',
    borderColor: '#F87171',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  diskWarningText: {
    color: '#991B1B',
    fontSize: 12,
    fontWeight: '600',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    padding: 16,
  },
  kpiCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  kpiValue: {
    marginTop: 6,
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  emeraldText: {
    color: '#047857',
  },
  amberText: {
    color: '#B45309',
  },
  alertCard: {
    marginHorizontal: 16,
    marginBottom: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
  },
  alertRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  alertName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  amberBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  roseBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: '#BE123C',
  },
});
