import { getSession } from './auth';

const API_BASE = __DEV__ ? 'http://localhost:3000' : 'https://api.smartattendance.com';

export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const token = await getSession();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  });
  const json = await res.json();
  console.log('API Response:', { path, status: res.status, body: json });
  if (!res.ok) throw new Error(json.error?.message || 'Request failed');
  return json;
}

// Like apiFetch but returns both the parsed JSON body and the response headers.
// Use this for auth sign-in where the bearer token is in the `set-auth-token` header.
export async function apiFetchWithResponse<T>(
  path: string,
  options?: RequestInit,
): Promise<{ body: T; headers: Headers; status: number }> {
  const token = await getSession();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  });
  const body = await res.json();
  if (!res.ok) throw new Error((body as any)?.error?.message || (body as any)?.message || 'Request failed');
  return { body, headers: res.headers, status: res.status };
}

export const api = {
  get: <T>(path: string) => apiFetch<T>(path),
  post: <T>(path: string, body: unknown) =>
    apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    apiFetch<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};
