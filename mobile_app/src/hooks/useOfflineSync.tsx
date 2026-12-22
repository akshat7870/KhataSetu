import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import NetInfo from '@react-native-community/netinfo';
import { Paths } from 'expo-file-system';
import { fetchMastersDelta, syncPendingBillsBatch } from '../api/billingApi';
import {
  confirmBillSyncedAndDeleteFromQueue,
  getSyncMetadataValue,
  insertPendingBill,
  listActiveCustomers,
  listActiveProducts,
  listPendingBills,
  purgeExpiredSyncedBills,
  setSyncMetadataValue,
  upsertMastersInSqlite,
} from '../database/offlineDatabase';
import { useAuth } from './useAuth';
import type { LocalCustomer, LocalProduct, PendingBillRecord } from '../types';

const MINIMUM_RECOMMENDED_FREE_BYTES = 500 * 1024 * 1024; // 500 MB

interface OfflineSyncContextValue {
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  isLowDiskSpace: boolean;
  freeDiskSpaceMb: number | null;
  products: LocalProduct[];
  customers: LocalCustomer[];
  pendingBills: PendingBillRecord[];
  queueOfflineBill: (bill: PendingBillRecord) => Promise<void>;
  syncPendingBillsNow: () => Promise<void>;
  refreshMasterCache: () => Promise<void>;
  reloadLocalRecords: () => Promise<void>;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue | undefined>(undefined);

export function OfflineSyncProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();

  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isLowDiskSpace, setIsLowDiskSpace] = useState<boolean>(false);
  const [freeDiskSpaceMb, setFreeDiskSpaceMb] = useState<number | null>(null);
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [customers, setCustomers] = useState<LocalCustomer[]>([]);
  const [pendingBills, setPendingBills] = useState<PendingBillRecord[]>([]);

  const checkDeviceFreeStorage = useCallback(() => {
    try {
      const availableBytes = Paths.availableDiskSpace;
      const availableMb = Math.floor(availableBytes / (1024 * 1024));
      setFreeDiskSpaceMb(availableMb);
      setIsLowDiskSpace(availableBytes < MINIMUM_RECOMMENDED_FREE_BYTES);
    } catch {
      setFreeDiskSpaceMb(null);
      setIsLowDiskSpace(false);
    }
  }, []);

  const reloadLocalRecords = useCallback(async () => {
    if (!user) {
      setProducts([]);
      setCustomers([]);
      setPendingBills([]);
      return;
    }

    const [localProducts, localCustomers, queuedBills] = await Promise.all([
      listActiveProducts(user.company_id),
      listActiveCustomers(user.company_id),
      listPendingBills(user.company_id),
    ]);

    setProducts(localProducts);
    setCustomers(localCustomers);
    setPendingBills(queuedBills);
  }, [user]);

  const refreshMasterCache = useCallback(async () => {
    if (!user || !isOnline || (user.role !== 'admin' && user.role !== 'staff')) {
      await reloadLocalRecords();
      return;
    }

    const metaKey = `mobile_masters_last_sync_${user.company_id}`;
    const lastSyncedAt = await getSyncMetadataValue(metaKey);

    try {
      const delta = await fetchMastersDelta(lastSyncedAt ?? undefined);
      await upsertMastersInSqlite(delta.products, delta.customers);
      await setSyncMetadataValue(metaKey, delta.server_synced_at);
    } catch {
      // Keep existing SQLite cache when server is temporarily unreachable.
    } finally {
      await reloadLocalRecords();
    }
  }, [user, isOnline, reloadLocalRecords]);

  const syncPendingBillsNow = useCallback(async () => {
    if (!user || !isOnline || (user.role !== 'admin' && user.role !== 'staff')) {
      return;
    }

    const queuedBills = await listPendingBills(user.company_id);

    if (queuedBills.length === 0) {
      await purgeExpiredSyncedBills();
      return;
    }

    setIsSyncing(true);

    try {
      const batchPayload = queuedBills.map((queuedBill) => {
        const parsedItems = JSON.parse(queuedBill.items_json) as Array<{
          product_id: number;
          quantity: number;
          unit_price: number;
          discount_amount: number;
        }>;

        return {
          client_uuid: queuedBill.client_uuid,
          customer_id: queuedBill.customer_id,
          invoice_date: queuedBill.invoice_date,
          place_of_supply_state_code: queuedBill.place_of_supply_state_code ?? undefined,
          paid_amount: queuedBill.paid_amount,
          items: parsedItems.map((item) => ({
            product_id: item.product_id,
            quantity: item.quantity,
            unit_price: item.unit_price,
            discount_amount: item.discount_amount,
          })),
        };
      });

      const response = await syncPendingBillsBatch(batchPayload);

      // Delete each bill from local queue ONLY after receiving 200 OK confirmation.
      if (response.status === 200) {
        for (const resultItem of response.results) {
          if (resultItem.status === 'success' && resultItem.server_invoice_number) {
            const matchedBill = queuedBills.find(
              (bill) => bill.client_uuid === resultItem.client_uuid
            );

            await confirmBillSyncedAndDeleteFromQueue(
              resultItem.client_uuid,
              user.company_id,
              resultItem.server_invoice_number,
              matchedBill?.total_amount ?? '0.00'
            );
          }
        }

        await refreshMasterCache();
      }

      await purgeExpiredSyncedBills();
      await reloadLocalRecords();
    } catch {
      // Leave pending bills intact in SQLite queue until server confirms 200 OK.
    } finally {
      setIsSyncing(false);
    }
  }, [user, isOnline, refreshMasterCache, reloadLocalRecords]);

  const queueOfflineBill = useCallback(
    async (bill: PendingBillRecord) => {
      await insertPendingBill(bill);
      await reloadLocalRecords();
    },
    [reloadLocalRecords]
  );

  useEffect(() => {
    checkDeviceFreeStorage();

    const unsubscribe = NetInfo.addEventListener((networkState) => {
      const reachable =
        Boolean(networkState.isConnected) && networkState.isInternetReachable !== false;
      setIsOnline(reachable);
    });

    return () => unsubscribe();
  }, [checkDeviceFreeStorage]);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      setProducts([]);
      setCustomers([]);
      setPendingBills([]);
      return;
    }

    void purgeExpiredSyncedBills()
      .then(() => reloadLocalRecords())
      .then(() => {
        if (isOnline) {
          return refreshMasterCache().then(() => syncPendingBillsNow());
        }
        return undefined;
      });
  }, [
    isAuthenticated,
    user,
    isOnline,
    reloadLocalRecords,
    refreshMasterCache,
    syncPendingBillsNow,
  ]);

  const value = useMemo<OfflineSyncContextValue>(
    () => ({
      isOnline,
      isSyncing,
      pendingSyncCount: pendingBills.length,
      isLowDiskSpace,
      freeDiskSpaceMb,
      products,
      customers,
      pendingBills,
      queueOfflineBill,
      syncPendingBillsNow,
      refreshMasterCache,
      reloadLocalRecords,
    }),
    [
      isOnline,
      isSyncing,
      pendingBills,
      isLowDiskSpace,
      freeDiskSpaceMb,
      products,
      customers,
      queueOfflineBill,
      syncPendingBillsNow,
      refreshMasterCache,
      reloadLocalRecords,
    ]
  );

  return <OfflineSyncContext.Provider value={value}>{children}</OfflineSyncContext.Provider>;
}

export function useOfflineSync(): OfflineSyncContextValue {
  const context = useContext(OfflineSyncContext);

  if (!context) {
    throw new Error('useOfflineSync must be used inside OfflineSyncProvider.');
  }

  return context;
}
