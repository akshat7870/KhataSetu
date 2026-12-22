import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { fetchMastersDelta, syncOfflineBills } from '../api/billingApi';
import { offlineDatabase } from '../db/offlineDatabase';
import { useAuth } from './useAuth';
import type { Customer, OfflinePendingBill, Product } from '../types';

const SEVEN_DAYS_IN_MILLISECONDS = 7 * 24 * 60 * 60 * 1000;

interface OfflineSyncContextValue {
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  cachedProducts: Product[];
  cachedCustomers: Customer[];
  pendingBills: OfflinePendingBill[];
  lastSyncMessage: string | null;
  queueBillOffline: (bill: OfflinePendingBill) => Promise<void>;
  syncPendingBillsNow: () => Promise<void>;
  refreshMasterCache: () => Promise<void>;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue | undefined>(undefined);

export function OfflineSyncProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [cachedProducts, setCachedProducts] = useState<Product[]>([]);
  const [cachedCustomers, setCachedCustomers] = useState<Customer[]>([]);
  const [pendingBills, setPendingBills] = useState<OfflinePendingBill[]>([]);
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null);

  const loadLocalState = useCallback(async () => {
    if (!user) {
      setCachedProducts([]);
      setCachedCustomers([]);
      setPendingBills([]);
      return;
    }

    const companyId = user.company_id;

    const [products, customers, queuedBills] = await Promise.all([
      offlineDatabase.products
        .where('company_id')
        .equals(companyId)
        .filter((product) => product.is_active && !product.deleted_at)
        .toArray(),
      offlineDatabase.customers
        .where('company_id')
        .equals(companyId)
        .filter((customer) => customer.is_active && !customer.deleted_at)
        .toArray(),
      offlineDatabase.pendingBills.where('company_id').equals(companyId).toArray(),
    ]);

    setCachedProducts(products);
    setCachedCustomers(customers);
    setPendingBills(queuedBills);
  }, [user]);

  const purgeExpiredSyncedBills = useCallback(async () => {
    const cutoffTimestamp = new Date(Date.now() - SEVEN_DAYS_IN_MILLISECONDS).toISOString();

    await offlineDatabase.syncedBills
      .where('synced_at')
      .below(cutoffTimestamp)
      .delete();
  }, []);

  const refreshMasterCache = useCallback(async () => {
    if (!user || !navigator.onLine || (user.role !== 'admin' && user.role !== 'staff')) {
      await loadLocalState();
      return;
    }

    const metadataKey = `masters_last_synced_company_${user.company_id}`;
    const existingSyncRecord = await offlineDatabase.syncMetadata.get(metadataKey);

    try {
      const deltaPayload = await fetchMastersDelta(existingSyncRecord?.value);

      await offlineDatabase.transaction(
        'rw',
        offlineDatabase.products,
        offlineDatabase.customers,
        offlineDatabase.syncMetadata,
        async () => {
          for (const product of deltaPayload.products) {
            if (product.deleted_at) {
              await offlineDatabase.products.delete(product.id);
            } else {
              await offlineDatabase.products.put(product);
            }
          }

          for (const customer of deltaPayload.customers) {
            if (customer.deleted_at) {
              await offlineDatabase.customers.delete(customer.id);
            } else {
              await offlineDatabase.customers.put(customer);
            }
          }

          await offlineDatabase.syncMetadata.put({
            key: metadataKey,
            value: deltaPayload.server_synced_at,
          });
        }
      );
    } finally {
      await loadLocalState();
    }
  }, [user, loadLocalState]);

  const syncPendingBillsNow = useCallback(async () => {
    if (!user || !navigator.onLine || (user.role !== 'admin' && user.role !== 'staff')) {
      return;
    }

    const queuedBills = await offlineDatabase.pendingBills
      .where('company_id')
      .equals(user.company_id)
      .toArray();

    if (queuedBills.length === 0) {
      await purgeExpiredSyncedBills();
      return;
    }

    setIsSyncing(true);

    try {
      const syncRequestBills = queuedBills.map((queuedBill) => ({
        client_uuid: queuedBill.client_uuid,
        customer_id: queuedBill.customer_id,
        invoice_date: queuedBill.invoice_date,
        place_of_supply_state_code: queuedBill.place_of_supply_state_code ?? undefined,
        paid_amount: queuedBill.paid_amount,
        notes: queuedBill.notes,
        items: queuedBill.items.map((lineItem) => ({
          product_id: lineItem.product_id,
          quantity: lineItem.quantity,
          unit_price: lineItem.unit_price,
          discount_amount: lineItem.discount_amount,
        })),
      }));

      const response = await syncOfflineBills(syncRequestBills);

      // Delete from local pending queue ONLY after receiving 200 OK server confirmation.
      if (response.status === 200) {
        let syncedCount = 0;

        for (const resultItem of response.results) {
          if (resultItem.status === 'success' && resultItem.server_invoice_number) {
            const matchedBill = queuedBills.find(
              (bill) => bill.client_uuid === resultItem.client_uuid
            );

            await offlineDatabase.transaction(
              'rw',
              offlineDatabase.pendingBills,
              offlineDatabase.syncedBills,
              async () => {
                await offlineDatabase.syncedBills.put({
                  client_uuid: resultItem.client_uuid,
                  company_id: user.company_id,
                  server_invoice_number: resultItem.server_invoice_number!,
                  total_amount: matchedBill?.total_amount ?? '0.00',
                  synced_at: new Date().toISOString(),
                });

                await offlineDatabase.pendingBills.delete(resultItem.client_uuid);
              }
            );

            syncedCount += 1;
          }
        }

        if (syncedCount > 0) {
          setLastSyncMessage(`Synced ${syncedCount} offline bill(s) to server.`);
          await refreshMasterCache();
        }
      }

      await purgeExpiredSyncedBills();
      await loadLocalState();
    } catch {
      setLastSyncMessage('Offline sync paused: server unreachable.');
    } finally {
      setIsSyncing(false);
    }
  }, [user, loadLocalState, purgeExpiredSyncedBills, refreshMasterCache]);

  const queueBillOffline = useCallback(
    async (bill: OfflinePendingBill) => {
      await offlineDatabase.pendingBills.put(bill);
      await loadLocalState();
    },
    [loadLocalState]
  );

  useEffect(() => {
    const handleOnlineEvent = () => {
      setIsOnline(true);
      void syncPendingBillsNow();
    };

    const handleOfflineEvent = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnlineEvent);
    window.addEventListener('offline', handleOfflineEvent);

    return () => {
      window.removeEventListener('online', handleOnlineEvent);
      window.removeEventListener('offline', handleOfflineEvent);
    };
  }, [syncPendingBillsNow]);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      setCachedProducts([]);
      setCachedCustomers([]);
      setPendingBills([]);
      return;
    }

    void purgeExpiredSyncedBills()
      .then(() => refreshMasterCache())
      .then(() => syncPendingBillsNow());
  }, [isAuthenticated, user, purgeExpiredSyncedBills, refreshMasterCache, syncPendingBillsNow]);

  const value = useMemo<OfflineSyncContextValue>(
    () => ({
      isOnline,
      isSyncing,
      pendingSyncCount: pendingBills.length,
      cachedProducts,
      cachedCustomers,
      pendingBills,
      lastSyncMessage,
      queueBillOffline,
      syncPendingBillsNow,
      refreshMasterCache,
    }),
    [
      isOnline,
      isSyncing,
      pendingBills,
      cachedProducts,
      cachedCustomers,
      lastSyncMessage,
      queueBillOffline,
      syncPendingBillsNow,
      refreshMasterCache,
    ]
  );

  return <OfflineSyncContext.Provider value={value}>{children}</OfflineSyncContext.Provider>;
}

export function useOfflineSync(): OfflineSyncContextValue {
  const context = useContext(OfflineSyncContext);

  if (!context) {
    throw new Error('useOfflineSync must be used inside an OfflineSyncProvider.');
  }

  return context;
}
