import { apiClient } from './client';
import type { InvoiceRecord, ProductImageRecord } from '../types';

export interface ServerProductPayload {
  id: number;
  company_id: number;
  name: string;
  sku: string | null;
  barcode: string | null;
  hsn_sac_code: string | null;
  batch_number: string | null;
  manufacturing_date: string | null;
  expiry_date: string | null;
  unit: string;
  purchase_price?: string | null;
  selling_price: string;
  mrp: string | null;
  stock_quantity: string;
  low_stock_threshold: string;
  gst_percent: string;
  thumbnail_url?: string | null;
  images?: ProductImageRecord[];
  is_active: boolean;
  deleted_at?: string | null;
  updated_at?: string;
}

export interface ServerCustomerPayload {
  id: number;
  company_id: number;
  name: string;
  phone: string | null;
  gstin: string | null;
  state_code: string | null;
  current_balance: string;
  is_active: boolean;
  deleted_at?: string | null;
  updated_at?: string;
}

export interface MastersDeltaPayload {
  server_synced_at: string;
  products: ServerProductPayload[];
  customers: ServerCustomerPayload[];
}

export interface SyncBillRequestItem {
  client_uuid: string;
  customer_id: number;
  invoice_date: string;
  place_of_supply_state_code?: string;
  paid_amount: number;
  items: Array<{
    product_id: number;
    quantity: number;
    unit_price: number;
    discount_amount: number;
  }>;
}

export interface SyncBillResponseItem {
  status: 'success' | 'failed';
  client_uuid: string;
  server_invoice_number?: string;
  message?: string;
}

export async function createInvoiceOnline(payload: SyncBillRequestItem): Promise<InvoiceRecord> {
  const response = await apiClient.post<{ invoice: InvoiceRecord }>('/invoices', payload);

  return response.data.invoice;
}

export async function syncPendingBillsBatch(bills: SyncBillRequestItem[]): Promise<{
  status: number;
  results: SyncBillResponseItem[];
}> {
  const response = await apiClient.post<{ results: SyncBillResponseItem[] }>('/sync/bills', {
    bills,
  });

  return {
    status: response.status,
    results: response.data.results,
  };
}

export async function fetchMastersDelta(lastSyncedAt?: string): Promise<MastersDeltaPayload> {
  const response = await apiClient.get<MastersDeltaPayload>('/sync/masters', {
    params: lastSyncedAt ? { last_synced_at: lastSyncedAt } : undefined,
  });

  return response.data;
}

export function getInvoicePdfUrl(invoiceId: number): string {
  const baseUrl = apiClient.defaults.baseURL ?? 'http://10.0.2.2:8000/api';

  return `${baseUrl}/invoices/${invoiceId}/pdf`;
}
