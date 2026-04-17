import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, LogOut, Smartphone } from 'lucide-react-native';
import React from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Device {
  id: string;
  deviceName: string;
  platform: 'ios' | 'android';
  boundAt: string;
}

// Raw shape from /api/notifications/preferences (one row per notification type)
interface PreferenceRow {
  id: string;
  userId: string;
  notificationType: NotificationType;
  pushEnabled: boolean;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

type NotificationType =
  | 'checkin_reminder'
  | 'checkout_reminder'
  | 'late_alert'
  | 'leave_status'
  | 'overtime'
  | 'streak_milestone'
  | 'report';

type ChannelKey = 'pushEnabled' | 'inAppEnabled' | 'emailEnabled';

const CHANNEL_LABELS: Record<ChannelKey, string> = {
  pushEnabled: 'Push',
  inAppEnabled: 'In-App',
  emailEnabled: 'Email',
};

const ALL_CHANNELS: ChannelKey[] = ['pushEnabled', 'inAppEnabled', 'emailEnabled'];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0]?.toUpperCase() ?? '')
    .slice(0, 2)
    .join('');
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

const NOTIFICATION_LABELS: Record<NotificationType, string> = {
  checkin_reminder: 'Check-in Reminder',
  checkout_reminder: 'Check-out Reminder',
  late_alert: 'Late Alert',
  leave_status: 'Leave Status',
  overtime: 'Overtime',
  streak_milestone: 'Streak Milestone',
  report: 'Report',
};

// ─── Section Header ───────────────────────────────────────────────────────────

function SectionHeader({ title }: { title: string }) {
  return (
    <Text className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mt-5 mb-2 ml-1">
      {title}
    </Text>
  );
}

// ─── Profile Screen ───────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();

  // ── Device info ───────────────────────────────────────────────────────────
  const { data: activeDevice, isLoading: deviceLoading } = useQuery<Device>({
    queryKey: ['device-active'],
    queryFn: () => api.get<Device>('/api/devices/active'),
  });

  // ── Notification preferences ──────────────────────────────────────────────
  const { data: prefRows = [], isLoading: prefsLoading } = useQuery<PreferenceRow[]>({
    queryKey: ['notification-preferences'],
    queryFn: () => api.get<PreferenceRow[]>('/api/notifications/preferences'),
  });

  const prefsByType = React.useMemo(() => {
    const map = new Map<NotificationType, PreferenceRow>();
    for (const row of prefRows) map.set(row.notificationType, row);
    return map;
  }, [prefRows]);

  const prefsMutation = useMutation({
    mutationFn: (body: { type: NotificationType } & Partial<Record<ChannelKey, boolean>>) =>
      api.patch('/api/notifications/preferences', body),
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: ['notification-preferences'] });
      const previous = queryClient.getQueryData<PreferenceRow[]>(['notification-preferences']) ?? [];
      const next = previous.map((row) =>
        row.notificationType === body.type ? { ...row, ...body } : row,
      );
      queryClient.setQueryData(['notification-preferences'], next);
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['notification-preferences'], context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
    },
  });

  function togglePref(type: NotificationType, channel: ChannelKey) {
    const current = prefsByType.get(type);
    if (!current) return;
    prefsMutation.mutate({ type, [channel]: !current[channel] } as {
      type: NotificationType;
    } & Partial<Record<ChannelKey, boolean>>);
  }

  // ── Handlers ──────────────────────────────────────────────────────────────
  function handleChangePassword() {
    Alert.alert('Change Password', 'Password change will be available in a future update.');
  }

  function handleLogout() {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
        },
      },
    ]);
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView className="flex-1 bg-gray-100" edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>

        {/* ── 1. User Info Card ─────────────────────────────────────── */}
        <View className="bg-white rounded-2xl p-5 shadow-sm">
          <View className="w-20 h-20 rounded-full bg-blue-600 justify-center items-center self-center mb-3.5">
            <Text className="text-white text-[30px] font-bold">
              {getInitials(user?.name ?? '?')}
            </Text>
          </View>
          <Text className="text-xl font-bold text-gray-900 text-center mb-1">{user?.name ?? 'Unknown'}</Text>
          <Text className="text-sm text-gray-500 text-center mb-3">{user?.email ?? ''}</Text>

          <View className="flex-row justify-center gap-2">
            <View className="bg-blue-50 px-3.5 py-1 rounded-full">
              <Text className="text-blue-600 text-xs font-semibold">
                {(user?.role ?? 'employee').replace('_', ' ').toUpperCase()}
              </Text>
            </View>
          </View>
        </View>

        {/* ── 2. Device Info ────────────────────────────────────────── */}
        <SectionHeader title="Device" />
        <View className="bg-white rounded-2xl p-5 shadow-sm">
          {deviceLoading ? (
            <ActivityIndicator color="#2563EB" />
          ) : activeDevice ? (
            <View className="flex-row items-center">
              <View className="mr-3.5">
                <Smartphone size={28} color="#6B7280" />
              </View>
              <View className="flex-1">
                <Text className="text-[15px] font-semibold text-gray-900 mb-0.5">{activeDevice.deviceName}</Text>
                <Text className="text-xs text-gray-500">
                  {activeDevice.platform.toUpperCase()} · Bound {formatDate(activeDevice.boundAt)}
                </Text>
              </View>
            </View>
          ) : (
            <Text className="text-sm text-gray-400 text-center">No active device bound</Text>
          )}
        </View>

        {/* ── 3. Notification Settings ──────────────────────────────── */}
        <SectionHeader title="Notification Settings" />
        <View className="bg-white rounded-2xl p-5 shadow-sm">
          {prefsLoading ? (
            <ActivityIndicator color="#2563EB" />
          ) : prefRows.length > 0 ? (
            <>
              {/* Column headers */}
              <View className="flex-row items-center mb-2 pb-2 border-b border-gray-100">
                <View className="flex-1" style={{ flex: 2 }} />
                {ALL_CHANNELS.map((ch) => (
                  <Text
                    key={ch}
                    style={{ width: 52, textAlign: 'center' }}
                    className="text-[11px] font-semibold text-gray-400"
                  >
                    {CHANNEL_LABELS[ch]}
                  </Text>
                ))}
              </View>

              {(Object.keys(NOTIFICATION_LABELS) as NotificationType[]).map((type, idx) => {
                const row = prefsByType.get(type);
                return (
                  <View
                    key={type}
                    className={`flex-row items-center py-2.5 ${idx > 0 ? 'border-t border-gray-100' : ''}`}
                  >
                    <Text className="text-sm text-gray-700 font-medium" style={{ flex: 2 }}>
                      {NOTIFICATION_LABELS[type]}
                    </Text>
                    {ALL_CHANNELS.map((ch) => (
                      <Switch
                        key={ch}
                        value={row?.[ch] ?? false}
                        onValueChange={() => togglePref(type, ch)}
                        trackColor={{ true: '#2563EB', false: '#D1D5DB' }}
                        thumbColor="#FFFFFF"
                        style={{ width: 52 }}
                      />
                    ))}
                  </View>
                );
              })}
            </>
          ) : (
            <Text className="text-sm text-gray-400 text-center">Unable to load preferences</Text>
          )}
        </View>

        {/* ── 4. Account Actions ────────────────────────────────────── */}
        <SectionHeader title="Account" />
        <View className="bg-white rounded-2xl p-5 shadow-sm">
          <TouchableOpacity
            className="flex-row items-center py-3"
            onPress={handleChangePassword}
            activeOpacity={0.7}
          >
            <Lock size={20} color="#6B7280" style={{ marginRight: 12 }} />
            <Text className="flex-1 text-[15px] font-medium text-gray-900">Change Password</Text>
            <Text className="text-2xl text-gray-400">›</Text>
          </TouchableOpacity>

          <View className="h-px bg-gray-100" />

          <TouchableOpacity
            className="flex-row items-center py-3"
            onPress={handleLogout}
            activeOpacity={0.7}
          >
            <LogOut size={20} color="#DC2626" style={{ marginRight: 12 }} />
            <Text className="flex-1 text-[15px] font-medium text-red-600">Sign Out</Text>
            <Text className="text-2xl text-red-600">›</Text>
          </TouchableOpacity>
        </View>

        <View className="h-4" />
      </ScrollView>
    </SafeAreaView>
  );
}
