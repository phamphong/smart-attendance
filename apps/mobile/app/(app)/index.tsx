import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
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

interface AttendanceStatus {
  checkedIn: boolean;
  checkInTime: string | null;
  checkOutTime: string | null;
}

export default function HomeScreen() {
  const { user } = useAuth();
  const [actionLoading, setActionLoading] = useState(false);

  const { data: status, refetch, isLoading } = useQuery<AttendanceStatus>({
    queryKey: ['attendance-status'],
    queryFn: () => api.get<AttendanceStatus>('/api/attendance/status'),
  });

  async function handleCheckIn() {
    setActionLoading(true);
    try {
      await api.post('/api/attendance/check-in', {});
      await refetch();
      Alert.alert('Success', 'Checked in successfully!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Check-in failed';
      Alert.alert('Error', msg);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCheckOut() {
    setActionLoading(true);
    try {
      await api.post('/api/attendance/check-out', {});
      await refetch();
      Alert.alert('Success', 'Checked out successfully!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Check-out failed';
      Alert.alert('Error', msg);
    } finally {
      setActionLoading(false);
    }
  }

  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.greeting}>Hello, {user?.name ?? 'there'} 👋</Text>
        <Text style={styles.date}>{dateStr}</Text>

        <View style={styles.card}>
          {isLoading ? (
            <ActivityIndicator color="#2563EB" />
          ) : (
            <>
              <Text style={styles.statusLabel}>Today's Status</Text>
              <View
                style={[
                  styles.statusBadge,
                  status?.checkedIn ? styles.badgeIn : styles.badgeOut,
                ]}
              >
                <Text style={styles.statusText}>
                  {status?.checkedIn ? 'Checked In' : 'Not Checked In'}
                </Text>
              </View>

              {status?.checkInTime && (
                <Text style={styles.timeText}>
                  In: {new Date(status.checkInTime).toLocaleTimeString()}
                </Text>
              )}
              {status?.checkOutTime && (
                <Text style={styles.timeText}>
                  Out: {new Date(status.checkOutTime).toLocaleTimeString()}
                </Text>
              )}
            </>
          )}
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[
              styles.actionBtn,
              styles.checkInBtn,
              (status?.checkedIn || actionLoading) && styles.btnDisabled,
            ]}
            onPress={handleCheckIn}
            disabled={status?.checkedIn || actionLoading}
            activeOpacity={0.8}
          >
            {actionLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.actionBtnText}>Check In</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionBtn,
              styles.checkOutBtn,
              (!status?.checkedIn || actionLoading) && styles.btnDisabled,
            ]}
            onPress={handleCheckOut}
            disabled={!status?.checkedIn || actionLoading}
            activeOpacity={0.8}
          >
            {actionLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.actionBtnText}>Check Out</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F9FAFB' },
  container: { padding: 20 },
  greeting: { fontSize: 22, fontWeight: '700', color: '#1E3A5F', marginBottom: 4 },
  date: { fontSize: 14, color: '#6B7280', marginBottom: 24 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    marginBottom: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  statusLabel: { fontSize: 13, color: '#6B7280', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  statusBadge: { paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20, marginBottom: 12 },
  badgeIn: { backgroundColor: '#DCFCE7' },
  badgeOut: { backgroundColor: '#FEE2E2' },
  statusText: { fontSize: 15, fontWeight: '600', color: '#111827' },
  timeText: { fontSize: 13, color: '#6B7280', marginTop: 4 },
  actions: { flexDirection: 'row', gap: 12 },
  actionBtn: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  checkInBtn: { backgroundColor: '#16A34A' },
  checkOutBtn: { backgroundColor: '#DC2626' },
  btnDisabled: { opacity: 0.4 },
  actionBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
