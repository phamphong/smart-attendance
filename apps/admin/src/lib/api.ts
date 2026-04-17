const API_BASE = '/api';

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
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    credentials: 'include',
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message || json?.message || 'Request failed');
  }
  return unwrap<T>(json);
}

export const api = {
  get: <T>(path: string) => apiFetch<T>(path),
  post: <T>(path: string, body: unknown) =>
    apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    apiFetch<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};
