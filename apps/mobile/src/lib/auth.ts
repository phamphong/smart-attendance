import * as SecureStore from 'expo-secure-store';

export async function saveSession(token: string): Promise<void> {
  await SecureStore.setItemAsync('session_token', token);
}

export async function getSession(): Promise<string | null> {
  return SecureStore.getItemAsync('session_token');
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync('session_token');
}
