import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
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

// Raw shape returned by /api/attendance/today (a row from attendance_records, or null)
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
        // Prefer WiFi check first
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
        // Fall back to GPS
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
  async function buildLocationPayload(): Promise<
    Pick<CheckInPayload, 'method' | 'wifiSsid' | 'latitude' | 'longitude'>
  > {
    // Re-check live location at the moment of action
    const wifi = await checkWifi();
    if (wifi.ssid) {
      return {
        method: 'wifi',
        wifiSsid: wifi.ssid,
        ...(wifi.bssid ? { wifiBssid: wifi.bssid } : {}),
      };
    }
    const gps = await checkGps();
    if (gps) {
      return { method: 'gps', latitude: gps.latitude, longitude: gps.longitude };
    }
    // No location available — default to wifi with no SSID
    return { method: 'wifi' };
  }

  async function handleCheckIn() {
    if (!branchIdForCheckIn) {
      Alert.alert('Error', 'You are not assigned to a branch yet. Contact admin.');
      return;
    }
    const locPayload = await buildLocationPayload();
    checkInMutation.mutate({
      branchId: branchIdForCheckIn,
      deviceFingerprint: getDeviceFingerprint(),
      ...locPayload,
    });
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

  // ── Status badge style ────────────────────────────────────────────────────
  const badgeStyle =
    status === 'on_time'
      ? styles.badgeOnTime
      : status === 'late'
      ? styles.badgeLate
      : styles.badgeNotIn;

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>

        {/* ── Status Header ─────────────────────────────────────────── */}
        <Text style={styles.greeting}>
          {getGreeting(user?.name ?? 'there')}
        </Text>
        <Text style={styles.date}>{dateStr}</Text>

        {/* ── Today's Status Card ───────────────────────────────────── */}
        <View style={styles.card}>
          {isLoading ? (
            <ActivityIndicator color="#2563EB" />
          ) : (
            <>
              <Text style={styles.cardTitle}>Today's Status</Text>

              <View style={[styles.statusBadge, badgeStyle]}>
                <Text style={styles.statusBadgeText}>{statusLabel(status)}</Text>
              </View>

              <View style={styles.timeRow}>
                <View style={styles.timeItem}>
                  <Text style={styles.timeLabel}>Check In</Text>
                  <Text style={styles.timeValue}>{formatTime(today?.checkInAt ?? null)}</Text>
                </View>
                <View style={styles.timeDivider} />
                <View style={styles.timeItem}>
                  <Text style={styles.timeLabel}>Check Out</Text>
                  <Text style={styles.timeValue}>{formatTime(today?.checkOutAt ?? null)}</Text>
                </View>
                <View style={styles.timeDivider} />
                <View style={styles.timeItem}>
                  <Text style={styles.timeLabel}>Total</Text>
                  <Text style={styles.timeValue}>{formatDuration(totalMinutes(today))}</Text>
                </View>
              </View>
            </>
          )}
        </View>

        {/* ── Auto Check-in Banner ──────────────────────────────────── */}
        {notCheckedIn && locationInfo.autoAvailable && !isLoading && (
          <View style={styles.autoBanner}>
            <View style={styles.autoBannerTextGroup}>
              <Text style={styles.autoBannerTitle}>Auto check-in available</Text>
              <Text style={styles.autoBannerSub}>
                {locationInfo.method === 'wifi'
                  ? `WiFi: ${locationInfo.ssid}`
                  : `GPS: ${locationInfo.latitude?.toFixed(4)}, ${locationInfo.longitude?.toFixed(4)}`}
              </Text>
              {locationInfo.isMock && (
                <Text style={styles.mockWarning}>
                  ⚠ Mock location detected
                </Text>
              )}
            </View>
            <TouchableOpacity
              style={styles.autoBannerBtn}
              onPress={handleCheckIn}
              disabled={isActionLoading}
              activeOpacity={0.8}
            >
              {isActionLoading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.autoBannerBtnText}>Confirm</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* ── Manual Check-in / Check-out Button ───────────────────── */}
        {!isLoading && (showCheckIn || showCheckOut) && (
          <TouchableOpacity
            style={[
              styles.mainBtn,
              showCheckIn ? styles.mainBtnCheckIn : styles.mainBtnCheckOut,
              isActionLoading && styles.mainBtnDisabled,
            ]}
            onPress={showCheckIn ? handleCheckIn : handleCheckOut}
            disabled={isActionLoading}
            activeOpacity={0.85}
          >
            {isActionLoading ? (
              <ActivityIndicator color="#fff" size="large" />
            ) : (
              <Text style={styles.mainBtnText}>
                {showCheckIn ? 'Check In' : 'Check Out'}
              </Text>
            )}
          </TouchableOpacity>
        )}

        {/* ── Anti-fraud location indicator ─────────────────────────── */}
        {(locationInfo.ssid || locationInfo.latitude !== null) && (
          <View style={styles.locationIndicator}>
            <Text style={styles.locationIndicatorText}>
              {locationInfo.method === 'wifi'
                ? `WiFi: ${locationInfo.ssid}`
                : `GPS: ${locationInfo.latitude?.toFixed(5)}, ${locationInfo.longitude?.toFixed(5)}`}
            </Text>
            {locationInfo.isMock && (
              <Text style={styles.locationMockWarning}>
                Mock location detected — check may be flagged
              </Text>
            )}
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F3F4F6' },
  container: { padding: 20, paddingBottom: 40 },

  // Header
  greeting: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1E3A5F',
    marginBottom: 4,
  },
  date: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 24,
  },

  // Today's card
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 14,
    textAlign: 'center',
  },
  statusBadge: {
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingVertical: 7,
    borderRadius: 20,
    marginBottom: 20,
  },
  badgeOnTime: { backgroundColor: '#DCFCE7' },
  badgeLate:   { backgroundColor: '#FEF3C7' },
  badgeNotIn:  { backgroundColor: '#FEE2E2' },
  statusBadgeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  timeItem: { alignItems: 'center', flex: 1 },
  timeDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#E5E7EB',
  },
  timeLabel: { fontSize: 11, color: '#9CA3AF', marginBottom: 4 },
  timeValue: { fontSize: 15, fontWeight: '600', color: '#1F2937' },

  // Auto check-in banner
  autoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  autoBannerTextGroup: { flex: 1, marginRight: 12 },
  autoBannerTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1D4ED8',
    marginBottom: 2,
  },
  autoBannerSub: { fontSize: 12, color: '#3B82F6' },
  mockWarning: { fontSize: 11, color: '#DC2626', marginTop: 4, fontWeight: '500' },
  autoBannerBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    minWidth: 80,
    alignItems: 'center',
  },
  autoBannerBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },

  // Main action button
  mainBtn: {
    borderRadius: 16,
    paddingVertical: 20,
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  mainBtnCheckIn:  { backgroundColor: '#16A34A' },
  mainBtnCheckOut: { backgroundColor: '#EA580C' },
  mainBtnDisabled: { opacity: 0.5 },
  mainBtnText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  // Work schedule card
  scheduleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  scheduleTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  scheduleRow: { flexDirection: 'row', gap: 24 },
  scheduleItem: {},
  scheduleLabel: { fontSize: 11, color: '#9CA3AF', marginBottom: 2 },
  scheduleValue: { fontSize: 16, fontWeight: '600', color: '#1F2937' },

  // Location indicator
  locationIndicator: {
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  locationIndicatorText: { fontSize: 11, color: '#6B7280', textAlign: 'center' },
  locationMockWarning: {
    fontSize: 11,
    color: '#DC2626',
    textAlign: 'center',
    marginTop: 4,
    fontWeight: '500',
  },
});
