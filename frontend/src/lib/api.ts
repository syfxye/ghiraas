/**
 * Thin REST client for the Laravel backend (Sanctum personal access tokens).
 * The app works fully offline without it; an account only adds cross-device sync and backup.
 */
import type { Role } from './publication';

export interface ApiUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields?: Record<string, string[]>,
  ) {
    super(message);
  }
}

async function call<T>(base: string, path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  if (!base) throw new ApiError(0, 'لم يُضبط عنوان الخادم.');
  let res: Response;
  try {
    res = await fetch(`${base.replace(/\/$/, '')}/api/v1${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(0, 'تعذّر الاتصال بالخادم. تحقق من الاتصال بالإنترنت.');
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.message ?? `خطأ من الخادم (${res.status})`, body?.errors);
  return body as T;
}

export const api = {
  register: (base: string, p: { name: string; email: string; password: string; password_confirmation: string }) =>
    call<{ token: string; user: ApiUser }>(base, '/auth/register', { method: 'POST', body: JSON.stringify({ ...p, device_name: 'web' }) }),
  login: (base: string, p: { email: string; password: string }) => call<{ token: string; user: ApiUser }>(base, '/auth/login', { method: 'POST', body: JSON.stringify({ ...p, device_name: 'web' }) }),
  forgotPassword: (base: string, email: string) => call<{ message: string }>(base, '/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  me: (base: string, token: string) => call<{ user: ApiUser }>(base, '/auth/me', { token }),
  logout: (base: string, token: string) => call<null>(base, '/auth/logout', { method: 'POST', token }),
  deleteAccount: (base: string, token: string, password: string) => call<null>(base, '/account', { method: 'DELETE', token, body: JSON.stringify({ password }) }),
};
