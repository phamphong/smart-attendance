import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { getDeviceFingerprint } from '@/lib/device';
import { useLocationCheck } from '@/hooks/useLocationCheck';

// ─── Types ────────────────────────────────────────────────────────────────────

type AttendanceStatusType = 'on_time' | 'late' | 'early_leave' | 'absent';
type DisplayStatus = AttendanceStatusType | 'not_checked_in';

interface TodayAttendance {
  id: string;
  userId: string;
  branchId: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkInMethod: 'wifi' | 'gps';
  checkOutMethod: 'wifi' | 'gps' | null;
  status: AttendanceStatusType;
  isManual: boolean;
  manualReason: string | null;
}

interface CheckInPayload {
  branchId: string;
  method: 'wifi' | 'gps';
  deviceFingerprint: string;
  wifiSsid?: string;
  wifiBssid?: string;
  latitude?: number;
  longitude?: number;
}

function totalMinutes(r: TodayAttendance | null | undefined): number | null {
  if (!r?.checkOutAt) return null;
  return Math.round(
    (new Date(r.checkOutAt).getTime() - new Date(r.checkInAt).getTime()) /
      60000,
  );
}

function displayStatus(r: TodayAttendance | null | undefined): DisplayStatus {
  if (!r) return 'not_checked_in';
  return r.status;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getGreeting(name: string): string {
  const hour = new Date().getHours();
  if (hour < 12) return `Good morning, ${name}`;
  if (hour < 17) return `Good afternoon, ${name}`;
  return `Good evening, ${name}`;
}

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDuration(minutes: number | null): string {
  if (minutes === null) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

function statusLabel(status: DisplayStatus): string {
  switch (status) {
    case 'on_time':         return 'On Time';
    case 'late':            return 'Late';
    case 'early_leave':     return 'Early Leave';
    case 'absent':          return 'Absent';
    case 'not_checked_in':  return 'Not Checked In';
  }
}

function statusBadgeClassName(status: DisplayStatus): string {
  switch (status) {
    case 'on_time':   return 'bg-green-100';
    case 'late':      return 'bg-yellow-100';
    default:          return 'bg-red-100';
  }
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const { user } = useAuth();
  const { checkWifi, checkGps } = useLocationCheck();
  const queryClient = useQueryClient();

  const [locationInfo, setLocationInfo] = useState<{
    ssid: string | null;
    bssid: string | null;
    latitude: number | null;
    longitude: number | null;
    isMock: boolean;
    method: 'wifi' | 'gps' | null;
    autoAvailable: boolean;
  }>({
    ssid: null,
    bssid: null,
    latitude: null,
    longitude: null,
    isMock: false,
    method: null,
    autoAvailable: false,
  });

  // ── Fetch today's attendance ──────────────────────────────────────────────
  const {
    data: today,
    isLoading,
    refetch,
  } = useQuery<TodayAttendance | null>({
    queryKey: ['attendance-today'],
    queryFn: () => api.get<TodayAttendance | null>('/api/attendance/today'),
  });

  const checkedIn = !!today;
  const branchIdForCheckIn =
    today?.branchId ??
    (user as unknown as { branchId?: string | null })?.branchId ??
    undefined;

  // ── Location check on mount (only if not yet checked in) ─────────────────
  useEffect(() => {
    if (checkedIn) return;
    (async () => {
      try {
        const wifi = await checkWifi();
        if (wifi.ssid) {
          setLocationInfo(prev => ({
            ...prev,
            ssid: wifi.ssid,
            bssid: wifi.bssid,
            method: 'wifi',
            autoAvailable: true,
          }));
          return;
        }
        const gps = await checkGps();
        if (gps) {
          setLocationInfo(prev => ({
            ...prev,
            latitude: gps.latitude,
            longitude: gps.longitude,
            isMock: gps.isMock ?? false,
            method: 'gps',
            autoAvailable: true,
          }));
        }
      } catch {
        // silently swallow — location is optional
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkedIn]);

  // ── Check-in mutation ─────────────────────────────────────────────────────
  const checkInMutation = useMutation({
    mutationFn: (payload: CheckInPayload) =>
      api.post('/api/attendance/check-in', payload),
    onSuccess: () => {
      Alert.alert('Success', 'Checked in successfully!');
      queryClient.invalidateQueries({ queryKey: ['attendance-today'] });
      refetch();
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Check-in failed';
      Alert.alert('Error', msg);
    },
  });

  // ── Check-out mutation ────────────────────────────────────────────────────
  const checkOutMutation = useMutation({
    mutationFn: (payload: Omit<CheckInPayload, 'branchId'>) =>
      api.post('/api/attendance/check-out', payload),
    onSuccess: () => {
      Alert.alert('Success', 'Checked out successfully!');
      queryClient.invalidateQueries({ queryKey: ['attendance-today'] });
      refetch();
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Check-out failed';
      Alert.alert('Error', msg);
    },
  });

  // ── Action handlers ───────────────────────────────────────────────────────
  // Collect BOTH signals when possible so the BE can validate whichever the
  // branch requires (wifi_only / gps_only / both). `method` is informational
  // here — the server enforces based on branch.locationMethod.
  async function buildLocationPayload(): Promise<
    Pick<CheckInPayload, 'method' | 'wifiSsid' | 'wifiBssid' | 'latitude' | 'longitude'>
  > {
    const [wifi, gps] = await Promise.all([checkWifi(), checkGps()]);
    const payload: Pick<
      CheckInPayload,
      'method' | 'wifiSsid' | 'wifiBssid' | 'latitude' | 'longitude'
    > = { method: wifi.ssid ? 'wifi' : 'gps' };

    if (wifi.ssid) payload.wifiSsid = wifi.ssid;
    if (wifi.bssid) payload.wifiBssid = wifi.bssid;
    if (gps) {
      payload.latitude = gps.latitude;
      payload.longitude = gps.longitude;
    }
    return payload;
  }

  async function handleCheckIn() {
    if (!branchIdForCheckIn) {
      Alert.alert('Error', 'You are not assigned to a branch yet. Contact admin.');
      return;
    }
    const locPayload = await buildLocationPayload();
    const payload = {
      branchId: branchIdForCheckIn,
      deviceFingerprint: getDeviceFingerprint(),
      ...locPayload,
    };
    if (__DEV__) {
      console.log('[check-in] payload:', JSON.stringify(payload, null, 2));
    }
    checkInMutation.mutate(payload);
  }

  async function handleCheckOut() {
    const locPayload = await buildLocationPayload();
    checkOutMutation.mutate({
      deviceFingerprint: getDeviceFingerprint(),
      ...locPayload,
    });
  }

  // ── Derived state ─────────────────────────────────────────────────────────
  const isActionLoading = checkInMutation.isPending || checkOutMutation.isPending;
  const checkedOut = Boolean(today?.checkOutAt);
  const notCheckedIn = !checkedIn;
  const showCheckIn = notCheckedIn;
  const showCheckOut = checkedIn && !checkedOut;
  const status = displayStatus(today);

  // ── Date string ───────────────────────────────────────────────────────────
  const dateStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView className="flex-1 bg-gray-100" edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>

        {/* ── Status Header ─────────────────────────────────────── */}
        <Text className="text-2xl font-bold mb-1" style={{ color: '#1E3A5F' }}>
          {getGreeting(user?.name ?? 'there')}
        </Text>
        <Text className="text-xs text-gray-500 mb-6">{dateStr}</Text>

        {/* ── Today's Status Card ───────────────────────────────────── */}
        <View className="bg-white rounded-2xl p-6 mb-4 shadow-sm">
          {isLoading ? (
            <ActivityIndicator color="#2563EB" />
          ) : (
            <>
              <Text className="text-xs font-semibold text-gray-400 uppercase tracking-widest text-center mb-3.5">
                Today's Status
              </Text>

              <View className={`self-center px-5 py-1.5 rounded-full mb-5 ${statusBadgeClassName(status)}`}>
                <Text className="text-sm font-semibold text-gray-900">{statusLabel(status)}</Text>
              </View>

              <View className="flex-row justify-around items-center">
                <View className="items-center flex-1">
                  <Text className="text-xs text-gray-400 mb-1">Check In</Text>
                  <Text className="text-base font-semibold text-gray-800">
                    {formatTime(today?.checkInAt ?? null)}
                  </Text>
                </View>
                <View className="w-px h-8 bg-gray-200" />
                <View className="items-center flex-1">
                  <Text className="text-xs text-gray-400 mb-1">Check Out</Text>
                  <Text className="text-base font-semibold text-gray-800">
                    {formatTime(today?.checkOutAt ?? null)}
                  </Text>
                </View>
                <View className="w-px h-8 bg-gray-200" />
                <View className="items-center flex-1">
                  <Text className="text-xs text-gray-400 mb-1">Total</Text>
                  <Text className="text-base font-semibold text-gray-800">
                    {formatDuration(totalMinutes(today))}
                  </Text>
                </View>
              </View>
            </>
          )}
        </View>

        {/* ── Auto Check-in Banner ──────────────────────────────────── */}
        {notCheckedIn && locationInfo.autoAvailable && !isLoading && (
          <View className="flex-row items-center bg-blue-50 rounded-xl p-4 mb-4 border border-blue-200">
            <View className="flex-1 mr-3">
              <Text className="text-sm font-semibold text-blue-700 mb-0.5">
                Auto check-in available
              </Text>
              <Text className="text-xs text-blue-500">
                {locationInfo.method === 'wifi'
                  ? `WiFi: ${locationInfo.ssid}`
                  : `GPS: ${locationInfo.latitude?.toFixed(4)}, ${locationInfo.longitude?.toFixed(4)}`}
              </Text>
              {locationInfo.isMock && (
                <View className="flex-row items-center gap-1 mt-1">
                  <AlertTriangle size={11} color="#DC2626" />
                  <Text className="text-xs text-red-600 font-medium">Mock location detected</Text>
                </View>
              )}
            </View>
            <TouchableOpacity
              className="bg-blue-600 rounded-xl px-4 py-2.5 items-center min-w-[80px]"
              onPress={handleCheckIn}
              disabled={isActionLoading}
              activeOpacity={0.8}
            >
              {isActionLoading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text className="text-white text-sm font-semibold">Confirm</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* ── Manual Check-in / Check-out Button ───────────────────── */}
        {!isLoading && (showCheckIn || showCheckOut) && (
          <TouchableOpacity
            className={`rounded-2xl py-5 items-center mb-4 shadow-md ${
              showCheckIn ? 'bg-green-600' : 'bg-orange-600'
            }`}
            style={isActionLoading ? { opacity: 0.5 } : undefined}
            onPress={showCheckIn ? handleCheckIn : handleCheckOut}
            disabled={isActionLoading}
            activeOpacity={0.85}
          >
            {isActionLoading ? (
              <ActivityIndicator color="#fff" size="large" />
            ) : (
              <Text className="text-white text-lg font-bold tracking-wide">
                {showCheckIn ? 'Check In' : 'Check Out'}
              </Text>
            )}
          </TouchableOpacity>
        )}

        {/* ── Anti-fraud location indicator ─────────────────────────── */}
        {(locationInfo.ssid || locationInfo.latitude !== null) && (
          <View className="bg-gray-50 rounded-lg p-2.5 border border-gray-200">
            <Text className="text-xs text-gray-500 text-center">
              {locationInfo.method === 'wifi'
                ? `WiFi: ${locationInfo.ssid}`
                : `GPS: ${locationInfo.latitude?.toFixed(5)}, ${locationInfo.longitude?.toFixed(5)}`}
            </Text>
            {locationInfo.isMock && (
              <Text className="text-xs text-red-600 text-center mt-1 font-medium">
                Mock location detected — check may be flagged
              </Text>
            )}
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}
