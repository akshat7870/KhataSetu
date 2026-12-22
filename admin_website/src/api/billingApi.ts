import { apiClient } from './client';
import type {
  CreateInvoicePayload,
  Customer,
  Invoice,
  Product,
  SyncBillResultItem,
} from '../types';

export interface MastersDeltaResponse {
  server_synced_at: string;
  products: Product[];
  customers: Customer[];
}

export async function createInvoiceOnline(payload: CreateInvoicePayload): Promise<Invoice> {
  const response = await apiClient.post<{ invoice: Invoice }>('/invoices', payload);

  return response.data.invoice;
}

export async function syncOfflineBills(bills: CreateInvoicePayload[]): Promise<{
  status: number;
  results: SyncBillResultItem[];
}> {
  const response = await apiClient.post<{ results: SyncBillResultItem[] }>('/sync/bills', { bills });

  return {
    status: response.status,
    results: response.data.results,
  };
}

export async function fetchMastersDelta(lastSyncedAt?: string): Promise<MastersDeltaResponse> {
  const response = await apiClient.get<MastersDeltaResponse>('/sync/masters', {
    params: lastSyncedAt ? { last_synced_at: lastSyncedAt } : undefined,
  });

  return response.data;
}

export function getInvoicePdfUrl(invoiceId: number): string {
  const baseUrl = apiClient.defaults.baseURL ?? 'http://127.0.0.1:8000/api';

  return `${baseUrl}/invoices/${invoiceId}/pdf`;
}
