import React, { createContext, useContext, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import * as Device from 'expo-device';
import { api, apiFetch, apiFetchWithResponse } from '@/lib/api';
import { clearSession, getSession, saveSession } from '@/lib/auth';
import { getDeviceFingerprint, getDevicePlatform } from '@/lib/device';

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
}

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    checkSession();
  }, []);

  async function checkSession() {
    try {
      const token = await getSession();
      if (!token) {
        setIsLoading(false);
        return;
      }
      const result = await apiFetch<{ user: User; session: unknown } | null>(
        '/api/auth/get-session',
      );
      if (result?.user) {
        setUser(result.user);
      } else {
        await clearSession();
      }
    } catch {
      await clearSession();
    } finally {
      setIsLoading(false);
    }
  }

  async function bindDevice() {
    const deviceInfo = {
      deviceFingerprint: getDeviceFingerprint(),
      deviceName:
        (Device as { deviceName?: string | null }).deviceName ??
        (Device as { modelName?: string | null }).modelName ??
        'Unknown device',
      platform: getDevicePlatform(),
    };

    try {
      await api.post('/api/devices/bind', deviceInfo);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : '';
      if (message?.includes('cooldown')) {
        Alert.alert(
          'Device Change',
          'Device change cooldown active. Contact admin.'
        );
      }
      // Non-cooldown errors are silently swallowed — binding failure shouldn't block login
    }
  }

  async function login(email: string, password: string): Promise<void> {
    const { body, headers } = await apiFetchWithResponse<{
      token?: string;
      user: User;
    }>('/api/auth/sign-in/email', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    // With the bearer plugin, better-auth returns the session token in the
    // `set-auth-token` response header (preferred for native/web without cookies).
    // Fall back to body.token for compatibility.
    const token = headers.get('set-auth-token') ?? body.token;
    if (!token) {
      throw new Error('No session token returned from sign-in');
    }

    await saveSession(token);
    setUser(body.user);
    await bindDevice();
  }

  async function logout(): Promise<void> {
    try {
      await api.post('/api/auth/sign-out', {});
    } catch {
      // Ignore sign-out errors
    } finally {
      await clearSession();
      setUser(null);
    }
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
