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

interface NotificationChannel {
  push: boolean;
  inApp: boolean;
  email: boolean;
}

interface NotificationPreferences {
  checkin_reminder: NotificationChannel;
  checkout_reminder: NotificationChannel;
  late_alert: NotificationChannel;
  leave_status: NotificationChannel;
  overtime: NotificationChannel;
  streak_milestone: NotificationChannel;
  report: NotificationChannel;
}

type NotificationType = keyof NotificationPreferences;
type ChannelKey = keyof NotificationChannel;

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
  const { data: prefs, isLoading: prefsLoading } = useQuery<NotificationPreferences>({
    queryKey: ['notification-preferences'],
    queryFn: () => api.get<NotificationPreferences>('/api/notifications/preferences'),
  });

  const prefsMutation = useMutation({
    mutationFn: (updated: NotificationPreferences) =>
      api.patch('/api/notifications/preferences', updated),
    onMutate: async (updated) => {
      await queryClient.cancelQueries({ queryKey: ['notification-preferences'] });
      const previous = queryClient.getQueryData<NotificationPreferences>(['notification-preferences']);
      queryClient.setQueryData(['notification-preferences'], updated);
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['notification-preferences'], context.previous);
      }
    },
  });

  function togglePref(type: NotificationType, channel: ChannelKey) {
    if (!prefs) return;
    const updated: NotificationPreferences = {
      ...prefs,
      [type]: {
        ...prefs[type],
        [channel]: !prefs[type]?.[channel],
      },
    };
    prefsMutation.mutate(updated);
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
          ) : prefs ? (
            <>
              {/* Column headers */}
              <View style={styles.prefHeaderRow}>
                <Text style={[styles.prefCol, styles.prefLabelHeader]} />
                <Text style={styles.prefChannelHeader}>Push</Text>
                <Text style={styles.prefChannelHeader}>In-App</Text>
                <Text style={styles.prefChannelHeader}>Email</Text>
              </View>

              {(Object.keys(NOTIFICATION_LABELS) as NotificationType[]).map((type, idx) => (
                <View
                  key={type}
                  style={[styles.prefRow, idx > 0 && styles.prefRowBorder]}
                >
                  <Text style={styles.prefLabel}>{NOTIFICATION_LABELS[type]}</Text>
                  {(['push', 'inApp', 'email'] as ChannelKey[]).map((ch) => (
                    <Switch
                      key={ch}
                      value={prefs[type]?.[ch]}
                      onValueChange={() => togglePref(type, ch)}
                      trackColor={{ true: '#2563EB', false: '#D1D5DB' }}
                      thumbColor="#FFFFFF"
                      style={styles.prefSwitch}
                    />
                  ))}
                </View>
              ))}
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
