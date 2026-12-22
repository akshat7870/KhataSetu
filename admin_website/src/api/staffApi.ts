import { apiClient } from './client';
import type { CreateStaffPayload, User } from '../types';

export async function fetchStaffMembers(): Promise<User[]> {
  const response = await apiClient.get<{ staff: User[] }>('/staff');

  return response.data.staff;
}

export async function createStaffMember(payload: CreateStaffPayload): Promise<User> {
  const response = await apiClient.post<{ staff: User }>('/staff/create', payload);

  return response.data.staff;
}

export async function toggleStaffActiveStatus(staffUserId: number): Promise<User> {
  const response = await apiClient.patch<{ staff: User }>(`/staff/${staffUserId}/toggle-status`);

  return response.data.staff;
}
