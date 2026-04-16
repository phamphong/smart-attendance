import { useQuery } from '@tanstack/react-query';
import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';

interface LeaderboardEntry {
  rank: number;
  userId: string;
  userName: string;
  department: string;
  score: number;
  attendanceRate: number;
}

export default function LeaderboardScreen() {
  const { data: entries, isLoading, isError } = useQuery<LeaderboardEntry[]>({
    queryKey: ['leaderboard'],
    queryFn: () => api.get<LeaderboardEntry[]>('/api/leaderboard'),
  });

  function rankMedal(rank: number) {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `${rank}`;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color="#2563EB" />
        </View>
      ) : isError ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>Failed to load leaderboard.</Text>
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item) => item.userId}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <Text style={styles.header}>Attendance Leaderboard</Text>
          }
          ListEmptyComponent={
            <Text style={styles.empty}>No data available.</Text>
          }
          renderItem={({ item }) => (
            <View style={[styles.row, item.rank <= 3 && styles.topRow]}>
              <Text style={styles.rank}>{rankMedal(item.rank)}</Text>
              <View style={styles.info}>
                <Text style={styles.name}>{item.userName}</Text>
                <Text style={styles.dept}>{item.department}</Text>
              </View>
              <View style={styles.scoreWrap}>
                <Text style={styles.score}>{item.score}</Text>
                <Text style={styles.rate}>{item.attendanceRate}%</Text>
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F9FAFB' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorText: { color: '#DC2626', fontSize: 15 },
  list: { padding: 16 },
  header: { fontSize: 18, fontWeight: '700', color: '#1E3A5F', marginBottom: 16, textAlign: 'center' },
  empty: { textAlign: 'center', color: '#9CA3AF', marginTop: 40, fontSize: 15 },
  row: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  topRow: { borderLeftWidth: 4, borderLeftColor: '#F59E0B' },
  rank: { fontSize: 20, width: 40, textAlign: 'center' },
  info: { flex: 1, marginLeft: 8 },
  name: { fontSize: 15, fontWeight: '600', color: '#111827' },
  dept: { fontSize: 12, color: '#6B7280' },
  scoreWrap: { alignItems: 'flex-end' },
  score: { fontSize: 16, fontWeight: '700', color: '#2563EB' },
  rate: { fontSize: 12, color: '#6B7280' },
});
