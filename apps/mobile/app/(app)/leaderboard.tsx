import { useQuery } from '@tanstack/react-query';
import { Award, Flame, Medal, Star, Trophy } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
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

function RankIcon({ rank }: { rank: number }) {
  if (rank === 1) return <Trophy size={18} color="#F59E0B" />;
  if (rank === 2) return <Medal size={18} color="#9CA3AF" />;
  if (rank === 3) return <Award size={18} color="#B45309" />;
  return <Text style={{ fontSize: 15, color: '#6B7280', fontWeight: '700' }}>#{rank}</Text>;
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

  // Derive my streaks from the leaderboard entry for the current user
  const myEntry = leaderboard?.find((e) => e.userId === user?.id);
  const myStreaks = myEntry
    ? { onTimeStreak: myEntry.onTimeStreak, fullTimeStreak: myEntry.fullTimeStreak }
    : undefined;

  return (
    <SafeAreaView className="flex-1 bg-gray-100" edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>

        {/* ── Period Toggle ──────────────────────────────────────────── */}
        <View className="flex-row bg-gray-200 rounded-xl p-1 mb-4">
          <TouchableOpacity
            className={`flex-1 py-2.5 rounded-[10px] items-center ${period === 'week' ? 'bg-white shadow-sm' : ''}`}
            onPress={() => setPeriod('week')}
            activeOpacity={0.8}
          >
            <Text className={`text-sm font-semibold ${period === 'week' ? 'text-gray-900' : 'text-gray-400'}`}>
              This Week
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            className={`flex-1 py-2.5 rounded-[10px] items-center ${period === 'month' ? 'bg-white shadow-sm' : ''}`}
            onPress={() => setPeriod('month')}
            activeOpacity={0.8}
          >
            <Text className={`text-sm font-semibold ${period === 'month' ? 'text-gray-900' : 'text-gray-400'}`}>
              This Month
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── My Streaks Card ────────────────────────────────────────── */}
        {myStreaks && (
          <View className="bg-white rounded-2xl p-5 mb-4 shadow-sm">
            <Text className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-4">
              My Streaks
            </Text>
            <View className="flex-row items-center">
              <View className="flex-1 items-center">
                <Text className="text-[32px] font-extrabold text-[#1E3A5F]">{myStreaks.onTimeStreak}</Text>
                <View className="flex-row items-center gap-1 mt-0.5">
                  <Flame size={13} color="#F59E0B" />
                  <Text className="text-xs text-gray-500">days On-time</Text>
                </View>
              </View>
              <View className="w-px h-10 bg-gray-200" />
              <View className="flex-1 items-center">
                <Text className="text-[32px] font-extrabold text-[#1E3A5F]">{myStreaks.fullTimeStreak}</Text>
                <View className="flex-row items-center gap-1 mt-0.5">
                  <Star size={13} color="#F59E0B" />
                  <Text className="text-xs text-gray-500">days Full-time</Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* ── Branch Leaderboard ─────────────────────────────────────── */}
        <View className="bg-white rounded-2xl p-4 mb-4 shadow-sm">
          <Text className="text-sm font-bold text-[#1E3A5F] mb-3.5">Branch Leaderboard</Text>

          {!branchId ? (
            <Text className="text-sm text-gray-400 text-center py-4">Branch information unavailable.</Text>
          ) : lbLoading ? (
            <View className="py-6 items-center">
              <ActivityIndicator color="#2563EB" />
            </View>
          ) : lbError ? (
            <Text className="text-red-500 text-sm text-center mb-3">Failed to load leaderboard.</Text>
          ) : !leaderboard?.length ? (
            <Text className="text-sm text-gray-400 text-center py-4">No data available.</Text>
          ) : (
            <>
              {/* Table header */}
              <View className="flex-row pb-2 border-b border-gray-200 mb-1">
                <Text className="text-[11px] font-semibold text-gray-400 uppercase w-10 text-center">#</Text>
                <Text className="text-[11px] font-semibold text-gray-400 uppercase flex-1 px-1">Name</Text>
                <View className="w-[38px] items-center">
                  <Flame size={13} color="#9CA3AF" />
                </View>
                <View className="w-[38px] items-center">
                  <Star size={13} color="#9CA3AF" />
                </View>
                <Text className="text-[11px] font-semibold text-gray-400 uppercase w-12 text-right">Score</Text>
              </View>

              {leaderboard.map((entry) => {
                const isMe = entry.userId === user?.id;
                return (
                  <View
                    key={entry.userId}
                    style={{ backgroundColor: rankBg(entry.position) }}
                    className={`flex-row items-center py-2.5 px-1 rounded-lg mb-0.5 ${isMe ? 'border border-[#BFDBFE]' : ''}`}
                  >
                    <View className="w-10 items-center">
                      <RankIcon rank={entry.position} />
                    </View>
                    <View className="flex-1 px-1">
                      <Text
                        className={`text-sm ${isMe ? 'font-bold text-blue-700' : 'font-medium text-gray-900'}`}
                        numberOfLines={1}
                      >
                        {entry.name}{isMe ? ' (You)' : ''}
                      </Text>
                    </View>
                    <Text
                      className="w-[38px] text-center text-sm font-semibold text-gray-700"
                      style={{ color: rankColor(entry.position) }}
                    >
                      {entry.onTimeStreak}
                    </Text>
                    <Text
                      className="w-[38px] text-center text-sm font-semibold text-gray-700"
                    >
                      {entry.fullTimeStreak}
                    </Text>
                    <Text className="w-12 text-right text-sm font-bold text-blue-600">
                      {entry.score}
                    </Text>
                  </View>
                );
              })}
            </>
          )}
        </View>

        {/* ── My Badges ─────────────────────────────────────────────── */}
        <View className="bg-white rounded-2xl p-4 mb-4 shadow-sm">
          <Text className="text-sm font-bold text-[#1E3A5F] mb-3.5">My Badges</Text>

          {badgesLoading ? (
            <View className="py-6 items-center">
              <ActivityIndicator color="#2563EB" />
            </View>
          ) : badges.length === 0 ? (
            <Text className="text-sm text-gray-400 text-center py-4">No badges earned yet. Keep it up!</Text>
          ) : (
            <View className="flex-row flex-wrap gap-2">
              {badges.map((badge, idx) => (
                <View
                  key={badge.id}
                  style={{ backgroundColor: badgeColor(idx) }}
                  className="px-3.5 py-2 rounded-full"
                >
                  <Text className="text-white text-sm font-semibold">{badge.name}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}
