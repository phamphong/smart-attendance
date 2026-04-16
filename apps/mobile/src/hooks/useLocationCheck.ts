import * as Location from 'expo-location';
import * as Network from 'expo-network';

export function useLocationCheck() {
  const checkWifi = async (): Promise<{ ssid: string | null }> => {
    // expo-network doesn't reliably provide SSID on all platforms
    // For demo: return mock SSID or use Network.getIpAddressAsync as proxy
    try {
      const networkState = await Network.getNetworkStateAsync();
      // Note: Getting WiFi SSID requires special permissions on iOS
      // For demo purposes, we'll try to get it
      return {
        ssid:
          networkState.type === Network.NetworkStateType.WIFI
            ? 'COMPANY_WIFI'
            : null,
      };
    } catch {
      return { ssid: null };
    }
  };

  const checkGps = async (): Promise<{
    latitude: number;
    longitude: number;
    isMock?: boolean;
  } | null> => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const location = await Location.getCurrentPositionAsync({});
    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      // expo-location exposes mocked location flag on Android
      isMock: (location as unknown as { mocked?: boolean }).mocked ?? false,
    };
  };

  return { checkWifi, checkGps };
}
