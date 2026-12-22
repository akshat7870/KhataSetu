import { apiClient } from './client';
import type { LoginResponse, UpdateProfilePayload, User } from '../types';

export async function loginWithCredentials(email: string, password: string): Promise<LoginResponse> {
  const response = await apiClient.post<LoginResponse>('/login', {
    email,
    password,
    device_name: 'khatasetu-mobile-app',
  });

  return response.data;
}

export async function logoutCurrentSession(): Promise<void> {
  await apiClient.post('/logout');
}

export async function fetchAuthenticatedUser(): Promise<User> {
  const response = await apiClient.get<{ user: User }>('/me');

  return response.data.user;
}

export async function updateUserProfile(payload: UpdateProfilePayload): Promise<User> {
  const response = await apiClient.put<{ user: User }>('/profile', payload);

  return response.data.user;
}

export async function updateUserPresence(isOnline: boolean): Promise<User> {
  const response = await apiClient.patch<{ user: User }>('/profile/presence', {
    is_online: isOnline,
  });

  return response.data.user;
}
