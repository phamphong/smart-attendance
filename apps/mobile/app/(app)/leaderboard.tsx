import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';

// ─── Types ────────────────────────────────────────────────────────────────────

interface LeaderboardEntry {
  position: number;
  userId: string;
  name: string;
  onTimeStreak: number;
  fullTimeStreak: number;
  score: number;
}

interface Badge {
  id: string;
  name: string;
  type: string;
  threshold: number;
  earnedAt: string;
}

type Period = 'week' | 'month';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getMonthParam(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getWeekParam(): string {
  const d = new Date();
  const day = d.getDay(); // 0=Sun
  const monday = new Date(d);
  monday.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  return monday.toISOString().split('T')[0];
}

function rankColor(rank: number): string {
  if (rank === 1) return '#F59E0B'; // gold
  if (rank === 2) return '#9CA3AF'; // silver
  if (rank === 3) return '#B45309'; // bronze
  return '#6B7280';
}

function rankBg(rank: number): string {
  if (rank === 1) return '#FFFBEB';
  if (rank === 2) return '#F9FAFB';
  if (rank === 3) return '#FFF7ED';
  return '#FFFFFF';
}

function rankLabel(rank: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return `#${rank}`;
}

// ─── Badge colors ─────────────────────────────────────────────────────────────

const BADGE_COLORS = [
  '#10b981', '#3b82f6', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#06b6d4',
];

function badgeColor(index: number): string {
  return BADGE_COLORS[index % BADGE_COLORS.length];
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function LeaderboardScreen() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<Period>('month');

  const periodParam = period === 'month' ? getMonthParam() : getWeekParam();
  const branchId = (user as unknown as { branchId?: string })?.branchId ?? '';

  const {
    data: leaderboard,
    isLoading: lbLoading,
    isError: lbError,
  } = useQuery<LeaderboardEntry[]>({
    queryKey: ['leaderboard', branchId, period],
    queryFn: () =>
      api.get<LeaderboardEntry[]>(
        `/api/leaderboard/branch/${branchId}?period=${periodParam}`
      ),
    enabled: !!branchId,
  });

  const {
    data: badges = [],
    isLoading: badgesLoading,
  } = useQuery<Badge[]>({
    queryKey: ['my-badges'],
    queryFn: () => api.get<Badge[]>('/api/badges/me'),
  });

  // Derive my streaks from the leaderboard entry for the current user (BE
  // doesn't expose a dedicated `/me` streak endpoint, and leaderboard already
  // has both onTimeStreak and fullTimeStreak per user).
  const myEntry = leaderboard?.find((e) => e.userId === user?.id);
  const myStreaks = myEntry
    ? { onTimeStreak: myEntry.onTimeStreak, fullTimeStreak: myEntry.fullTimeStreak }
    : undefined;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>

        {/* ── Period Toggle ──────────────────────────────────────────── */}
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleBtn, period === 'week' && styles.toggleBtnActive]}
            onPress={() => setPeriod('week')}
            activeOpacity={0.8}
          >
            <Text style={[styles.toggleText, period === 'week' && styles.toggleTextActive]}>
              This Week
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, period === 'month' && styles.toggleBtnActive]}
            onPress={() => setPeriod('month')}
            activeOpacity={0.8}
          >
            <Text style={[styles.toggleText, period === 'month' && styles.toggleTextActive]}>
              This Month
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── My Streaks Card ────────────────────────────────────────── */}
        {myStreaks && (
          <View style={styles.streaksCard}>
            <Text style={styles.cardTitle}>My Streaks</Text>
            <View style={styles.streaksRow}>
              <View style={styles.streakItem}>
                <Text style={styles.streakValue}>{myStreaks.onTimeStreak}</Text>
                <Text style={styles.streakLabel}>days 🔥 On-time</Text>
              </View>
              <View style={styles.streakDivider} />
              <View style={styles.streakItem}>
                <Text style={styles.streakValue}>{myStreaks.fullTimeStreak}</Text>
                <Text style={styles.streakLabel}>days ⭐ Full-time</Text>
              </View>
            </View>
          </View>
        )}

        {/* ── Branch Leaderboard ─────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Branch Leaderboard</Text>

          {!branchId ? (
            <Text style={styles.noData}>Branch information unavailable.</Text>
          ) : lbLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color="#2563EB" />
            </View>
          ) : lbError ? (
            <Text style={styles.errorText}>Failed to load leaderboard.</Text>
          ) : !leaderboard?.length ? (
            <Text style={styles.noData}>No data available.</Text>
          ) : (
            <>
              {/* Table header */}
              <View style={styles.tableHeader}>
                <Text style={[styles.colRank, styles.tableHeaderText]}>#</Text>
                <Text style={[styles.colName, styles.tableHeaderText]}>Name</Text>
                <Text style={[styles.colStreak, styles.tableHeaderText]}>🔥</Text>
                <Text style={[styles.colStreak, styles.tableHeaderText]}>⭐</Text>
                <Text style={[styles.colScore, styles.tableHeaderText]}>Score</Text>
              </View>

              {leaderboard.map((entry) => {
                const isMe = entry.userId === user?.id;
                return (
                  <View
                    key={entry.userId}
                    style={[
                      styles.tableRow,
                      { backgroundColor: rankBg(entry.position) },
                      isMe && styles.tableRowMe,
                    ]}
                  >
                    <Text style={[styles.colRank, { color: rankColor(entry.position), fontWeight: '700' }]}>
                      {rankLabel(entry.position)}
                    </Text>
                    <View style={styles.colName}>
                      <Text style={[styles.nameText, isMe && styles.nameMeText]} numberOfLines={1}>
                        {entry.name}{isMe ? ' (You)' : ''}
                      </Text>
                    </View>
                    <Text style={[styles.colStreak, styles.streakNum]}>{entry.onTimeStreak}</Text>
                    <Text style={[styles.colStreak, styles.streakNum]}>{entry.fullTimeStreak}</Text>
                    <Text style={[styles.colScore, styles.scoreText]}>{entry.score}</Text>
                  </View>
                );
              })}
            </>
          )}
        </View>

        {/* ── My Badges ─────────────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>My Badges</Text>

          {badgesLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color="#2563EB" />
            </View>
          ) : badges.length === 0 ? (
            <Text style={styles.noData}>No badges earned yet. Keep it up!</Text>
          ) : (
            <View style={styles.badgesWrap}>
              {badges.map((badge, idx) => (
                <View
                  key={badge.id}
                  style={[styles.badgePill, { backgroundColor: badgeColor(idx) }]}
                >
                  <Text style={styles.badgePillText}>{badge.name}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F3F4F6' },
  container: { padding: 16, paddingBottom: 40 },
  center: { paddingVertical: 24, alignItems: 'center' },
  errorText: { color: '#ef4444', fontSize: 14, textAlign: 'center', marginBottom: 12 },
  noData: { color: '#9CA3AF', fontSize: 14, textAlign: 'center', paddingVertical: 16 },

  // Period toggle
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  toggleBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  toggleText: { fontSize: 14, fontWeight: '600', color: '#9CA3AF' },
  toggleTextActive: { color: '#111827' },

  // Streaks card
  streaksCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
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
    marginBottom: 16,
  },
  streaksRow: { flexDirection: 'row', alignItems: 'center' },
  streakItem: { flex: 1, alignItems: 'center' },
  streakDivider: { width: 1, height: 40, backgroundColor: '#E5E7EB' },
  streakValue: { fontSize: 32, fontWeight: '800', color: '#1E3A5F' },
  streakLabel: { fontSize: 12, color: '#6B7280', marginTop: 2 },

  // Section
  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E3A5F',
    marginBottom: 14,
  },

  // Table
  tableHeader: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    marginBottom: 4,
  },
  tableHeaderText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#9CA3AF',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 8,
    marginBottom: 2,
  },
  tableRowMe: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },

  // Columns
  colRank: { width: 40, textAlign: 'center', fontSize: 15 },
  colName: { flex: 1, paddingHorizontal: 4 },
  colStreak: { width: 38, textAlign: 'center', fontSize: 13 },
  colScore: { width: 48, textAlign: 'right', fontSize: 13 },

  nameText: { fontSize: 14, fontWeight: '500', color: '#111827' },
  nameMeText: { fontWeight: '700', color: '#1D4ED8' },
  streakNum: { color: '#374151', fontWeight: '600' },
  scoreText: { color: '#2563EB', fontWeight: '700' },

  // Badges
  badgesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  badgePill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  badgePillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
});
