import * as Device from 'expo-device';
import { Platform } from 'react-native';

export function getDeviceFingerprint(): string {
  return `${Device.modelId ?? 'unknown'}-${Device.osInternalBuildId ?? 'unknown'}`;
}

export function getDevicePlatform(): 'ios' | 'android' {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}
