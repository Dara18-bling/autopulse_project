import axios, { AxiosError } from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';

export const TOKEN_STORAGE_KEY = 'autopulse_jwt_token';
export const SESSION_EXPIRED_STORAGE_KEY = 'autopulse_session_expired_notice';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ message?: string; errors?: string[] }>) => {
    if (error.response?.status === 401) {
      const url = error.config?.url || '';
      if (!url.includes('/auth/login') && !url.includes('/auth/register')) {
        sessionStorage.setItem(SESSION_EXPIRED_STORAGE_KEY, 'true');
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        window.dispatchEvent(new Event('autopulse:unauthorized'));
      }
    }
    return Promise.reject(error);
  },
);

export function extractApiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string; errors?: string[] }
      | undefined;
    if (data?.errors && data.errors.length > 0) {
      return data.errors.join(' ');
    }
    if (data?.message) {
      return data.message;
    }
    if (!error.response) {
      return 'Unable to reach the AutoPulse backend server. Verify it is running.';
    }
  }
  return error instanceof Error ? error.message : 'An unexpected error occurred.';
}
