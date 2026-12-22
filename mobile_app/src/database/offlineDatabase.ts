import * as SQLite from 'expo-sqlite';
import type { ServerCustomerPayload, ServerProductPayload } from '../api/billingApi';
import type { LocalCustomer, LocalProduct, PendingBillRecord } from '../types';

const DATABASE_NAME = 'khatasetu_offline.db';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function initializeSchema(database: SQLite.SQLiteDatabase): Promise<void> {
  // Enable WAL mode for smooth concurrent reads and writes on mobile SQLite.
  await database.execAsync('PRAGMA journal_mode = WAL;');

  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY NOT NULL,
      company_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      sku TEXT,
      barcode TEXT,
      hsn_sac_code TEXT,
      batch_number TEXT,
      manufacturing_date TEXT,
      expiry_date TEXT,
      unit TEXT NOT NULL,
      purchase_price TEXT,
      selling_price TEXT NOT NULL,
      mrp TEXT,
      stock_quantity TEXT NOT NULL,
      low_stock_threshold TEXT NOT NULL,
      gst_percent TEXT NOT NULL,
      thumbnail_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_products_barcode ON products (barcode);
    CREATE INDEX IF NOT EXISTS idx_products_name ON products (product_name);
    CREATE INDEX IF NOT EXISTS idx_products_sku ON products (sku);

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY NOT NULL,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      gstin TEXT,
      state_code TEXT,
      current_balance TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pending_bills (
      client_uuid TEXT PRIMARY KEY NOT NULL,
      company_id INTEGER NOT NULL,
      customer_id INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      invoice_date TEXT NOT NULL,
      place_of_supply_state_code TEXT,
      paid_amount REAL NOT NULL,
      is_inter_state INTEGER NOT NULL DEFAULT 0,
      subtotal_amount TEXT NOT NULL,
      discount_amount TEXT NOT NULL,
      taxable_amount TEXT NOT NULL,
      cgst_amount TEXT NOT NULL,
      sgst_amount TEXT NOT NULL,
      igst_amount TEXT NOT NULL,
      total_tax_amount TEXT NOT NULL,
      total_amount TEXT NOT NULL,
      items_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS synced_bills (
      client_uuid TEXT PRIMARY KEY NOT NULL,
      company_id INTEGER NOT NULL,
      server_invoice_number TEXT NOT NULL,
      total_amount TEXT NOT NULL,
      synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_metadata (
      meta_key TEXT PRIMARY KEY NOT NULL,
      meta_value TEXT NOT NULL
    );
  `);

  // Safe additive column migrations for devices created before thumbnails, MRP, mfg date, or cost existed.
  for (const alterSql of [
    'ALTER TABLE products ADD COLUMN mrp TEXT;',
    'ALTER TABLE products ADD COLUMN thumbnail_url TEXT;',
    'ALTER TABLE products ADD COLUMN manufacturing_date TEXT;',
    'ALTER TABLE products ADD COLUMN purchase_price TEXT;',
  ]) {
    try {
      await database.execAsync(alterSql);
    } catch {
      // Column already exists on this device.
    }
  }
}

export async function getOfflineDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = (async () => {
      const database = await SQLite.openDatabaseAsync(DATABASE_NAME);
      await initializeSchema(database);
      return database;
    })();
  }

  return databasePromise;
}

export async function getSyncMetadataValue(key: string): Promise<string | null> {
  const database = await getOfflineDatabase();
  const row = await database.getFirstAsync<{ meta_value: string }>(
    'SELECT meta_value FROM sync_metadata WHERE meta_key = ? LIMIT 1',
    [key]
  );

  return row?.meta_value ?? null;
}

export async function setSyncMetadataValue(key: string, value: string): Promise<void> {
  const database = await getOfflineDatabase();
  await database.runAsync(
    'INSERT OR REPLACE INTO sync_metadata (meta_key, meta_value) VALUES (?, ?)',
    [key, value]
  );
}

export async function upsertMastersInSqlite(
  products: ServerProductPayload[],
  customers: ServerCustomerPayload[]
): Promise<void> {
  const database = await getOfflineDatabase();

  await database.withTransactionAsync(async () => {
    for (const product of products) {
      if (product.deleted_at) {
        await database.runAsync('DELETE FROM products WHERE id = ?', [product.id]);
      } else {
        await database.runAsync(
          `INSERT OR REPLACE INTO products (
            id, company_id, product_name, sku, barcode, hsn_sac_code, batch_number,
            manufacturing_date, expiry_date, unit, purchase_price, selling_price, mrp,
            stock_quantity, low_stock_threshold, gst_percent, thumbnail_url, is_active, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            product.id,
            product.company_id,
            product.name,
            product.sku,
            product.barcode,
            product.hsn_sac_code,
            product.batch_number,
            product.manufacturing_date ?? null,
            product.expiry_date,
            product.unit,
            product.purchase_price ?? null,
            product.selling_price,
            product.mrp ?? null,
            product.stock_quantity,
            product.low_stock_threshold,
            product.gst_percent,
            product.thumbnail_url ?? null,
            product.is_active ? 1 : 0,
            product.updated_at ?? new Date().toISOString(),
          ]
        );
      }
    }

    for (const customer of customers) {
      if (customer.deleted_at) {
        await database.runAsync('DELETE FROM customers WHERE id = ?', [customer.id]);
      } else {
        await database.runAsync(
          `INSERT OR REPLACE INTO customers (
            id, company_id, name, phone, gstin, state_code, current_balance, is_active, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            customer.id,
            customer.company_id,
            customer.name,
            customer.phone,
            customer.gstin,
            customer.state_code,
            customer.current_balance,
            customer.is_active ? 1 : 0,
            customer.updated_at ?? new Date().toISOString(),
          ]
        );
      }
    }
  });
}

export async function listActiveProducts(companyId: number, queryText = ''): Promise<LocalProduct[]> {
  const database = await getOfflineDatabase();
  const normalized = queryText.trim();

  if (normalized.length === 0) {
    return database.getAllAsync<LocalProduct>(
      'SELECT * FROM products WHERE company_id = ? AND is_active = 1 ORDER BY product_name ASC',
      [companyId]
    );
  }

  const likePattern = `%${normalized}%`;
  return database.getAllAsync<LocalProduct>(
    `SELECT * FROM products
     WHERE company_id = ? AND is_active = 1
       AND (product_name LIKE ? OR barcode LIKE ? OR sku LIKE ?)
     ORDER BY product_name ASC`,
    [companyId, likePattern, likePattern, likePattern]
  );
}

export async function findProductByBarcode(
  companyId: number,
  barcode: string
): Promise<LocalProduct | null> {
  const database = await getOfflineDatabase();

  return database.getFirstAsync<LocalProduct>(
    'SELECT * FROM products WHERE company_id = ? AND barcode = ? AND is_active = 1 LIMIT 1',
    [companyId, barcode]
  );
}

export async function listActiveCustomers(companyId: number): Promise<LocalCustomer[]> {
  const database = await getOfflineDatabase();

  return database.getAllAsync<LocalCustomer>(
    'SELECT * FROM customers WHERE company_id = ? AND is_active = 1 ORDER BY name ASC',
    [companyId]
  );
}

export async function insertPendingBill(bill: PendingBillRecord): Promise<void> {
  const database = await getOfflineDatabase();

  await database.runAsync(
    `INSERT OR REPLACE INTO pending_bills (
      client_uuid, company_id, customer_id, customer_name, customer_phone,
      invoice_date, place_of_supply_state_code, paid_amount, is_inter_state,
      subtotal_amount, discount_amount, taxable_amount, cgst_amount, sgst_amount,
      igst_amount, total_tax_amount, total_amount, items_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      bill.client_uuid,
      bill.company_id,
      bill.customer_id,
      bill.customer_name,
      bill.customer_phone,
      bill.invoice_date,
      bill.place_of_supply_state_code,
      bill.paid_amount,
      bill.is_inter_state,
      bill.subtotal_amount,
      bill.discount_amount,
      bill.taxable_amount,
      bill.cgst_amount,
      bill.sgst_amount,
      bill.igst_amount,
      bill.total_tax_amount,
      bill.total_amount,
      bill.items_json,
      bill.created_at,
    ]
  );
}

export async function listPendingBills(companyId: number): Promise<PendingBillRecord[]> {
  const database = await getOfflineDatabase();

  return database.getAllAsync<PendingBillRecord>(
    'SELECT * FROM pending_bills WHERE company_id = ? ORDER BY created_at ASC',
    [companyId]
  );
}

export async function confirmBillSyncedAndDeleteFromQueue(
  clientUuid: string,
  companyId: number,
  serverInvoiceNumber: string,
  totalAmount: string
): Promise<void> {
  const database = await getOfflineDatabase();

  await database.withTransactionAsync(async () => {
    await database.runAsync(
      `INSERT OR REPLACE INTO synced_bills (
        client_uuid, company_id, server_invoice_number, total_amount, synced_at
      ) VALUES (?, ?, ?, ?, ?)`,
      [clientUuid, companyId, serverInvoiceNumber, totalAmount, new Date().toISOString()]
    );

    await database.runAsync('DELETE FROM pending_bills WHERE client_uuid = ?', [clientUuid]);
  });
}

export async function purgeExpiredSyncedBills(): Promise<void> {
  const database = await getOfflineDatabase();
  const cutoffIsoDate = new Date(Date.now() - SEVEN_DAYS_MS).toISOString();

  await database.runAsync('DELETE FROM synced_bills WHERE synced_at < ?', [cutoffIsoDate]);
}
