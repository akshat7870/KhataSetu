import Dexie, { type Table } from 'dexie';
import type {
  Customer,
  OfflinePendingBill,
  Product,
  SyncedBillArchive,
} from '../types';

export interface SyncMetadataRecord {
  key: string;
  value: string;
}

class KhataSetuOfflineDatabase extends Dexie {
  products!: Table<Product, number>;
  customers!: Table<Customer, number>;
  pendingBills!: Table<OfflinePendingBill, string>;
  syncedBills!: Table<SyncedBillArchive, string>;
  syncMetadata!: Table<SyncMetadataRecord, string>;

  constructor() {
    super('KhataSetuOfflineDB');

    this.version(1).stores({
      products: 'id, company_id, name, barcode, is_active, updated_at',
      customers: 'id, company_id, name, phone, is_active, updated_at',
      pendingBills: 'client_uuid, company_id, created_at',
      syncedBills: 'client_uuid, company_id, synced_at',
      syncMetadata: 'key',
    });
  }
}

export const offlineDatabase = new KhataSetuOfflineDatabase();
