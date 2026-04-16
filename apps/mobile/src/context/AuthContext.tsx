import React, { createContext, useContext, useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';
import * as Device from 'expo-device';
import { api, apiFetch } from '@/lib/api';
import { clearSession, getSession, saveSession } from '@/lib/auth';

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
      const sessionUser = await apiFetch<User>('/api/auth/get-session');
      setUser(sessionUser);
    } catch {
      await clearSession();
    } finally {
      setIsLoading(false);
    }
  }

  async function bindDevice() {
    const deviceInfo = {
      deviceFingerprint: `${Device.modelId ?? 'unknown'}-${Device.osInternalBuildId ?? 'unknown'}`,
      deviceName: Device.deviceName ?? Device.modelName ?? 'Unknown',
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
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
    const result = await api.post<{ token: string; user: User }>(
      '/api/auth/sign-in/email',
      { email, password }
    );
    await saveSession(result.token);
    setUser(result.user);
    // Auto-bind device after successful login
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
