import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { getSession } from './auth';

/**
 * Resolve the API base URL for the current runtime:
 * - Production: use EXPO_PUBLIC_API_URL or the hardcoded prod host.
 * - Dev on web: localhost works because the browser runs on the dev machine.
 * - Dev on a physical device / emulator (Expo Go): localhost is the device
 *   itself, so we derive the dev machine's LAN IP from Expo's hostUri.
 * - Optionally override everything via EXPO_PUBLIC_API_URL at dev time.
 */
function resolveApiBase(): string {
  const override =
    (process.env.EXPO_PUBLIC_API_URL as string | undefined) ??
    (Constants.expoConfig?.extra?.apiUrl as string | undefined);
  if (override) return override.replace(/\/$/, '');

  if (!__DEV__) {
    return 'https://api.smartattendance.com';
  }

  // Web dev: same host as the Metro dev server, port 3000
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      return `${window.location.protocol}//${window.location.hostname}:3000`;
    }
    return 'http://localhost:3000';
  }

  // Native dev (iOS/Android via Expo Go): derive LAN IP from Expo hostUri.
  // hostUri looks like "192.168.1.42:8081" or "exp://192.168.1.42:8081".
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as unknown as { expoGoConfig?: { debuggerHost?: string } })
      .expoGoConfig?.debuggerHost ??
    (Constants as unknown as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } })
      .manifest2?.extra?.expoGo?.debuggerHost;

  if (hostUri) {
    const host = hostUri.split(':')[0].replace(/^https?:\/\//, '');
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:3000`;
    }
  }

  // Fallback: Android emulator maps host machine to 10.0.2.2; iOS simulator can use localhost.
  if (Platform.OS === 'android') return 'http://10.0.2.2:3000';
  return 'http://localhost:3000';
}

const API_BASE = resolveApiBase();
if (__DEV__) {
  console.log('[api] Using API base:', API_BASE);
}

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
      // better-auth requires an Origin header for CSRF checks. React Native's
      // fetch doesn't add one automatically for non-browser requests, so we
      // send the app's custom scheme — matched against trustedOrigins.
      Origin: 'smart-attendance://',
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
      // better-auth requires an Origin header for CSRF checks. React Native's
      // fetch doesn't add one automatically for non-browser requests, so we
      // send the app's custom scheme — matched against trustedOrigins.
      Origin: 'smart-attendance://',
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
