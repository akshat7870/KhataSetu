import { apiClient } from './client';
import type { FinancialSummary, InvoiceRecord } from '../types';

export async function fetchFinancialSummary(): Promise<FinancialSummary> {
  const response = await apiClient.get<FinancialSummary>('/admin/financial-summary');

  return response.data;
}

export async function fetchInvoices(): Promise<InvoiceRecord[]> {
  const response = await apiClient.get<{ invoices: InvoiceRecord[] }>('/invoices');

  return response.data.invoices;
}
