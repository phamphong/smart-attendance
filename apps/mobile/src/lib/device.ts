import * as Device from 'expo-device';
import { Platform } from 'react-native';

/**
 * Stable per-device identifier for attendance anti-fraud (device binding).
 * expo-device fields can be null on web / simulators / Expo Go, so this
 * is defensive: always returns a non-empty string. Same value must be
 * used at bind-time and check-in-time so DevicesService.getActiveDevice
 * matches on subsequent requests.
 */
export function getDeviceFingerprint(): string {
  try {
    const modelId =
      (Device as { modelId?: string | null }).modelId ?? 'unknown';
    const buildId =
      (Device as { osInternalBuildId?: string | null }).osInternalBuildId ??
      'unknown';
    const raw = `${modelId}-${buildId}`;
    return raw.trim().length > 0 ? raw : 'unknown-unknown';
  } catch {
    return 'unknown-unknown';
  }
}

export function getDevicePlatform(): 'ios' | 'android' {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}
