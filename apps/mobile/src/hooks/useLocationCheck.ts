import NetInfo from '@react-native-community/netinfo';
import * as Location from 'expo-location';
import { Platform } from 'react-native';

export interface WifiInfo {
  ssid: string | null;
  bssid: string | null;
}

export interface GpsInfo {
  latitude: number;
  longitude: number;
  isMock?: boolean;
}

/**
 * Read the currently connected WiFi SSID/BSSID.
 *
 * Platform notes:
 * - Expo Go cannot read the real SSID — its sandbox doesn't expose the
 *   required native APIs. To test against real branch configs in Expo Go,
 *   set EXPO_PUBLIC_DEV_SSID (and optionally EXPO_PUBLIC_DEV_BSSID) and
 *   the hook will return that value when on WiFi.
 * - iOS standalone builds require:
 *     1. `com.apple.developer.networking.wifi-info` entitlement (see app.json)
 *     2. Foreground location permission (Apple requires it for SSID access)
 * - Android requires ACCESS_WIFI_STATE (added by expo-network) AND
 *   foreground location permission at runtime.
 */
async function readWifi(): Promise<WifiInfo> {
  // Dev / Expo Go override — lets you test real branch configs without
  // a native build.
  const devSsid = process.env.EXPO_PUBLIC_DEV_SSID;
  if (devSsid) {
    return {
      ssid: devSsid,
      bssid: process.env.EXPO_PUBLIC_DEV_BSSID ?? null,
    };
  }

  try {
    // SSID-access on iOS/Android requires location permission at runtime.
    await Location.requestForegroundPermissionsAsync();

    const state = await NetInfo.fetch();
    if (state.type !== 'wifi' || !state.details) {
      return { ssid: null, bssid: null };
    }

    const details = state.details as {
      ssid?: string | null;
      bssid?: string | null;
    };
    const rawSsid = details.ssid ?? null;
    const rawBssid = details.bssid ?? null;

    // iOS sometimes returns "<not supported>" or "<unknown ssid>" when the
    // entitlement / permission isn't granted. Normalise those to null so
    // callers can detect the failure and fall back to GPS.
    const looksUnusable =
      !rawSsid ||
      rawSsid.startsWith('<') ||
      rawSsid === 'unknown ssid';

    return {
      ssid: looksUnusable ? null : rawSsid,
      bssid: rawBssid,
    };
  } catch (err) {
    if (__DEV__) console.warn('[wifi] read failed:', err);
    return { ssid: null, bssid: null };
  }
}

async function readGps(): Promise<GpsInfo | null> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;

  const location = await Location.getCurrentPositionAsync({});
  return {
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
    // expo-location exposes `mocked` on Android for mock-location detection
    isMock: (location as unknown as { mocked?: boolean }).mocked ?? false,
  };
}

export function useLocationCheck() {
  return {
    checkWifi: readWifi,
    checkGps: readGps,
    platform: Platform.OS,
  };
}
