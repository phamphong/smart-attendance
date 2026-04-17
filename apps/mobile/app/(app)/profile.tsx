import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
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

const PLATFORM_ICONS: Record<string, string> = {
  ios: '🍎',
  android: '🤖',
};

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
  return <Text style={styles.sectionTitle}>{title}</Text>;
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
  // BE returns an array (one row per notification type). Look up by type.
  const { data: prefRows = [], isLoading: prefsLoading } = useQuery<PreferenceRow[]>({
    queryKey: ['notification-preferences'],
    queryFn: () => api.get<PreferenceRow[]>('/api/notifications/preferences'),
  });

  const prefsByType = React.useMemo(() => {
    const map = new Map<NotificationType, PreferenceRow>();
    for (const row of prefRows) map.set(row.notificationType, row);
    return map;
  }, [prefRows]);

  // BE accepts PATCH { type, pushEnabled?, inAppEnabled?, emailEnabled? } — one type at a time.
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
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>

        {/* ── 1. User Info Card ─────────────────────────────────────── */}
        <View style={styles.card}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {getInitials(user?.name ?? '?')}
            </Text>
          </View>
          <Text style={styles.name}>{user?.name ?? 'Unknown'}</Text>
          <Text style={styles.email}>{user?.email ?? ''}</Text>

          <View style={styles.metaRow}>
            <View style={styles.roleTag}>
              <Text style={styles.roleText}>
                {(user?.role ?? 'employee').replace('_', ' ').toUpperCase()}
              </Text>
            </View>
          </View>
        </View>

        {/* ── 2. Device Info ────────────────────────────────────────── */}
        <SectionHeader title="Device" />
        <View style={styles.card}>
          {deviceLoading ? (
            <ActivityIndicator color="#2563EB" />
          ) : activeDevice ? (
            <View style={styles.deviceRow}>
              <Text style={styles.deviceIcon}>
                {PLATFORM_ICONS[activeDevice.platform] ?? '📱'}
              </Text>
              <View style={styles.deviceInfo}>
                <Text style={styles.deviceName}>{activeDevice.deviceName}</Text>
                <Text style={styles.deviceMeta}>
                  {activeDevice.platform.toUpperCase()} · Bound {formatDate(activeDevice.boundAt)}
                </Text>
              </View>
            </View>
          ) : (
            <Text style={styles.emptyText}>No active device bound</Text>
          )}
        </View>

        {/* ── 3. Notification Settings ──────────────────────────────── */}
        <SectionHeader title="Notification Settings" />
        <View style={styles.card}>
          {prefsLoading ? (
            <ActivityIndicator color="#2563EB" />
          ) : prefRows.length > 0 ? (
            <>
              {/* Column headers */}
              <View style={styles.prefHeaderRow}>
                <Text style={[styles.prefCol, styles.prefLabelHeader]} />
                {ALL_CHANNELS.map((ch) => (
                  <Text key={ch} style={styles.prefChannelHeader}>
                    {CHANNEL_LABELS[ch]}
                  </Text>
                ))}
              </View>

              {(Object.keys(NOTIFICATION_LABELS) as NotificationType[]).map((type, idx) => {
                const row = prefsByType.get(type);
                return (
                  <View
                    key={type}
                    style={[styles.prefRow, idx > 0 && styles.prefRowBorder]}
                  >
                    <Text style={styles.prefLabel}>{NOTIFICATION_LABELS[type]}</Text>
                    {ALL_CHANNELS.map((ch) => (
                      <Switch
                        key={ch}
                        value={row?.[ch] ?? false}
                        onValueChange={() => togglePref(type, ch)}
                        trackColor={{ true: '#2563EB', false: '#D1D5DB' }}
                        thumbColor="#FFFFFF"
                        style={styles.prefSwitch}
                      />
                    ))}
                  </View>
                );
              })}
            </>
          ) : (
            <Text style={styles.emptyText}>Unable to load preferences</Text>
          )}
        </View>

        {/* ── 4. Account Actions ────────────────────────────────────── */}
        <SectionHeader title="Account" />
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={handleChangePassword}
            activeOpacity={0.7}
          >
            <Text style={styles.actionIcon}>🔒</Text>
            <Text style={styles.actionText}>Change Password</Text>
            <Text style={styles.actionChevron}>›</Text>
          </TouchableOpacity>

          <View style={styles.actionDivider} />

          <TouchableOpacity
            style={styles.actionRow}
            onPress={handleLogout}
            activeOpacity={0.7}
          >
            <Text style={styles.actionIcon}>🚪</Text>
            <Text style={[styles.actionText, styles.actionTextDanger]}>Sign Out</Text>
            <Text style={[styles.actionChevron, styles.actionChevronDanger]}>›</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F3F4F6' },
  scroll: { padding: 16, paddingBottom: 32 },

  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: 20,
    marginBottom: 8,
    marginLeft: 4,
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },

  // User card
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },
  avatarText: { color: '#FFFFFF', fontSize: 30, fontWeight: '700' },
  name: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 4,
  },
  email: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 12,
  },
  metaRow: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  roleTag: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 20,
  },
  roleText: { color: '#2563EB', fontSize: 12, fontWeight: '600' },

  // Device card
  deviceRow: { flexDirection: 'row', alignItems: 'center' },
  deviceIcon: { fontSize: 28, marginRight: 14 },
  deviceInfo: { flex: 1 },
  deviceName: { fontSize: 15, fontWeight: '600', color: '#111827', marginBottom: 2 },
  deviceMeta: { fontSize: 12, color: '#6B7280' },

  emptyText: { fontSize: 13, color: '#9CA3AF', textAlign: 'center' },

  // Notification preferences
  prefHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  prefCol: { flex: 1 },
  prefLabelHeader: { flex: 2 },
  prefChannelHeader: {
    width: 52,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  prefRowBorder: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  prefLabel: { flex: 2, fontSize: 13, color: '#374151', fontWeight: '500' },
  prefSwitch: { width: 52 },

  // Action rows
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  actionIcon: { fontSize: 20, marginRight: 12 },
  actionText: { flex: 1, fontSize: 15, fontWeight: '500', color: '#111827' },
  actionTextDanger: { color: '#DC2626' },
  actionChevron: { fontSize: 22, color: '#9CA3AF' },
  actionChevronDanger: { color: '#DC2626' },
  actionDivider: { height: 1, backgroundColor: '#F3F4F6' },

  bottomSpacer: { height: 16 },
});
