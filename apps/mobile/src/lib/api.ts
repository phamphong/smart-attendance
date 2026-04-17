import { getSession } from './auth';

const API_BASE = __DEV__ ? 'http://localhost:3000' : 'https://api.smartattendance.com';

/**
 * Auto-unwrap the `{ data, meta, error }` envelope used by our custom endpoints,
 * while passing through responses from better-auth routes (which return their
 * own shape without the envelope).
 */
function unwrap<T>(json: any): T {
  if (
    json &&
    typeof json === 'object' &&
    !Array.isArray(json) &&
    'data' in json &&
    'error' in json
  ) {
    return json.data as T;
  }
  return json as T;
}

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
  if (!res.ok) {
    throw new Error(json?.error?.message || json?.message || 'Request failed');
  }
  return unwrap<T>(json);
}

// Like apiFetch but returns both the parsed JSON body (auto-unwrapped) and the
// response headers. Use this for auth sign-in where the bearer token is in the
// `set-auth-token` header.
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
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message || json?.message || 'Request failed');
  }
  return { body: unwrap<T>(json), headers: res.headers, status: res.status };
}

export const api = {
  get: <T>(path: string) => apiFetch<T>(path),
  post: <T>(path: string, body: unknown) =>
    apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    apiFetch<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};
