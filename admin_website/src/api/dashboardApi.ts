import { apiClient } from './client';
import type { Customer, FinancialSummary, Invoice, Product } from '../types';

export async function fetchFinancialSummary(): Promise<FinancialSummary> {
  const response = await apiClient.get<FinancialSummary>('/admin/financial-summary');

  return response.data;
}

export async function fetchInvoices(): Promise<Invoice[]> {
  const response = await apiClient.get<{ invoices: Invoice[] }>('/invoices');

  return response.data.invoices;
}

export async function fetchCustomers(): Promise<Customer[]> {
  const response = await apiClient.get<{ customers: Customer[] }>('/customers');

  return response.data.customers;
}

export async function fetchInventoryProducts(): Promise<Product[]> {
  const response = await apiClient.get<{ products: Product[] }>('/products');

  return response.data.products;
}
