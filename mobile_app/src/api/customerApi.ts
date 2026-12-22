import { apiClient } from './client';
import type { CustomerFormPayload } from '../types';
import type { ServerCustomerPayload } from './billingApi';

export async function createCustomer(payload: CustomerFormPayload): Promise<ServerCustomerPayload> {
  const response = await apiClient.post<{ customer: ServerCustomerPayload }>(
    '/customers',
    payload
  );

  return response.data.customer;
}
