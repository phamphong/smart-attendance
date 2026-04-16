import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';

// ─── Types ────────────────────────────────────────────────────────────────────

type NotificationType =
  | 'checkin_reminder'
  | 'checkout_reminder'
  | 'late_alert'
  | 'leave_status'
  | 'overtime'
  | 'streak_milestone'
  | 'report';

interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TYPE_ICONS: Record<NotificationType, string> = {
  checkin_reminder: '🔔',
  checkout_reminder: '⏰',
  late_alert: '⚠️',
  leave_status: '📋',
  overtime: '⏱',
  streak_milestone: '🔥',
  report: '📊',
};

function typeIcon(type: NotificationType): string {
  return TYPE_ICONS[type] ?? '🔔';
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

// ─── Notification Item ────────────────────────────────────────────────────────

function NotificationItem({
  item,
  onPress,
}: {
  item: AppNotification;
  onPress: (id: string) => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.item, !item.isRead && styles.itemUnread]}
      onPress={() => onPress(item.id)}
      activeOpacity={0.75}
    >
      <View style={styles.iconContainer}>
        <Text style={styles.icon}>{typeIcon(item.type)}</Text>
      </View>

      <View style={styles.itemBody}>
        <View style={styles.itemHeader}>
          <Text style={[styles.itemTitle, !item.isRead && styles.itemTitleUnread]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.itemTime}>{timeAgo(item.createdAt)}</Text>
        </View>
        <Text style={styles.itemText} numberOfLines={2}>
          {item.body}
        </Text>
      </View>

      {!item.isRead && <View style={styles.unreadDot} />}
    </TouchableOpacity>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function NotificationsScreen() {
  const queryClient = useQueryClient();

  const {
    data: notifications,
    isLoading,
    refetch,
    isRefetching,
  } = useQuery<AppNotification[]>({
    queryKey: ['notifications'],
    queryFn: () => api.get<AppNotification[]>('/api/notifications?limit=50'),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      api.patch(`/api/notifications/${id}/read`, {}),
    onSuccess: (_data, id) => {
      queryClient.setQueryData<AppNotification[]>(['notifications'], (prev) =>
        prev?.map((n) => (n.id === id ? { ...n, isRead: true } : n)) ?? []
      );
      queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
    },
  });

  const handlePress = useCallback(
    (id: string) => {
      const item = notifications?.find((n) => n.id === id);
      if (item && !item.isRead) {
        markReadMutation.mutate(id);
      }
    },
    [notifications, markReadMutation]
  );

  const unreadCount = notifications?.filter((n) => !n.isRead).length ?? 0;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {unreadCount > 0 && (
        <View style={styles.unreadBanner}>
          <Text style={styles.unreadBannerText}>
            {unreadCount} unread notification{unreadCount !== 1 ? 's' : ''} — tap to mark read
          </Text>
        </View>
      )}

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      ) : (
        <FlatList
          data={notifications ?? []}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <NotificationItem item={item} onPress={handlePress} />
          )}
          contentContainerStyle={
            (notifications?.length ?? 0) === 0
              ? styles.emptyContainer
              : styles.listContent
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor="#2563EB"
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyInner}>
              <Text style={styles.emptyIcon}>🔔</Text>
              <Text style={styles.emptyTitle}>All caught up!</Text>
              <Text style={styles.emptySubtitle}>No notifications yet.</Text>
            </View>
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F3F4F6' },

  unreadBanner: {
    backgroundColor: '#EFF6FF',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#BFDBFE',
  },
  unreadBannerText: {
    fontSize: 12,
    color: '#1D4ED8',
    fontWeight: '500',
    textAlign: 'center',
  },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingVertical: 8 },
  emptyContainer: { flex: 1 },
  emptyInner: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
  },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 4,
  },
  emptySubtitle: { fontSize: 14, color: '#6B7280' },

  separator: { height: 1, backgroundColor: '#E5E7EB', marginLeft: 72 },

  item: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  itemUnread: { backgroundColor: '#F0F7FF' },

  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  icon: { fontSize: 20 },

  itemBody: { flex: 1 },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    flex: 1,
    marginRight: 8,
  },
  itemTitleUnread: { fontWeight: '700', color: '#111827' },
  itemTime: { fontSize: 11, color: '#9CA3AF', flexShrink: 0 },
  itemText: { fontSize: 13, color: '#6B7280', lineHeight: 18 },

  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2563EB',
    marginLeft: 8,
  },
});
