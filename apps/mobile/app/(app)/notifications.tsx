import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, ClipboardList, Flame } from 'lucide-react-native';
import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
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

function TypeIcon({ type }: { type: NotificationType }) {
  const props = { size: 20, color: '#6B7280' };
  switch (type) {
    case 'checkin_reminder':
    case 'checkout_reminder':
      return <Bell {...props} />;
    case 'leave_status':
      return <ClipboardList {...props} />;
    case 'streak_milestone':
      return <Flame {...props} color="#F59E0B" />;
    default:
      return <Bell {...props} />;
  }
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
      className={`flex-row items-center py-3.5 px-4 ${item.isRead ? 'bg-white' : 'bg-[#F0F7FF]'}`}
      onPress={() => onPress(item.id)}
      activeOpacity={0.75}
    >
      <View className="w-11 h-11 rounded-full bg-gray-100 justify-center items-center mr-3">
        <TypeIcon type={item.type} />
      </View>

      <View className="flex-1">
        <View className="flex-row justify-between items-center mb-0.5">
          <Text
            className={`text-sm flex-1 mr-2 ${item.isRead ? 'font-medium text-gray-700' : 'font-bold text-gray-900'}`}
            numberOfLines={1}
          >
            {item.title}
          </Text>
          <Text className="text-[11px] text-gray-400 shrink-0">{timeAgo(item.createdAt)}</Text>
        </View>
        <Text className="text-sm text-gray-500 leading-[18px]" numberOfLines={2}>
          {item.body}
        </Text>
      </View>

      {!item.isRead && <View className="w-2 h-2 rounded-full bg-blue-500 ml-2" />}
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
    <SafeAreaView className="flex-1 bg-gray-100" edges={['bottom']}>
      {unreadCount > 0 && (
        <View className="bg-blue-50 py-2 px-4 border-b border-[#BFDBFE]">
          <Text className="text-xs text-blue-700 font-medium text-center">
            {unreadCount} unread notification{unreadCount !== 1 ? 's' : ''} — tap to mark read
          </Text>
        </View>
      )}

      {isLoading ? (
        <View className="flex-1 justify-center items-center">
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
              ? { flex: 1 }
              : { paddingVertical: 8 }
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor="#2563EB"
            />
          }
          ListEmptyComponent={
            <View className="flex-1 justify-center items-center pt-[100px]">
              <Bell size={48} color="#D1D5DB" />
              <Text className="text-lg font-bold text-gray-900 mt-3 mb-1">All caught up!</Text>
              <Text className="text-sm text-gray-500">No notifications yet.</Text>
            </View>
          }
          ItemSeparatorComponent={() => (
            <View className="h-px bg-gray-200" style={{ marginLeft: 72 }} />
          )}
        />
      )}
    </SafeAreaView>
  );
}
