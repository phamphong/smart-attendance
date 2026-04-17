import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import ManualAttendanceForm from '@/components/ManualAttendanceForm';

// ─── Types ────────────────────────────────────────────────────────────────────

type AttendanceStatus = 'on_time' | 'late' | 'early_leave' | 'absent';
type DisplayStatus = AttendanceStatus | 'leave' | 'manual' | 'none';

// Raw shape returned by /api/attendance/me (matches BE attendanceRecords row)
interface AttendanceRecord {
  id: string;
  userId: string;
  branchId: string;
  checkInAt: string;        // ISO timestamp
  checkOutAt: string | null;
  checkInMethod: 'wifi' | 'gps';
  checkOutMethod: 'wifi' | 'gps' | null;
  status: AttendanceStatus;
  isManual: boolean;
  manualReason: string | null;
  wifiSsid: string | null;
  latitude: number | null;
  longitude: number | null;
  createdAt: string;
}

function displayStatus(r: AttendanceRecord): DisplayStatus {
  if (r.isManual) return 'manual';
  return r.status;
}

function totalMinutes(r: AttendanceRecord): number | null {
  if (!r.checkOutAt) return null;
  return Math.round(
    (new Date(r.checkOutAt).getTime() - new Date(r.checkInAt).getTime()) /
      60000,
  );
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const STATUS_COLORS: Record<DisplayStatus, string> = {
  on_time:     '#10b981',
  late:        '#f59e0b',
  early_leave: '#f97316',
  absent:      '#ef4444',
  leave:       '#3b82f6',
  manual:      '#6b7280',
  none:        '#F3F4F6',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function padDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function buildCalendarGrid(year: number, month: number): (number | null)[][] {
  const firstDay = new Date(year, month, 1).getDay(); // 0=Sun…6=Sat
  // Convert Sunday-based to Monday-based (Mon=0 … Sun=6)
  const startOffset = (firstDay === 0 ? 6 : firstDay - 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  // Pad to complete the last row
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

function statusLabel(status: DisplayStatus): string {
  switch (status) {
    case 'on_time':     return 'On Time';
    case 'late':        return 'Late';
    case 'early_leave': return 'Early Leave';
    case 'absent':      return 'Absent';
    case 'leave':       return 'Leave';
    case 'manual':      return 'Manual';
    case 'none':        return '—';
  }
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function HistoryScreen() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth()); // 0-indexed
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [showManual, setShowManual] = useState(false);

  // Build date range for query
  const startDate = padDate(year, month, 1);
  const endDate = padDate(year, month, new Date(year, month + 1, 0).getDate());

  const { data: records, isLoading, isError } = useQuery<AttendanceRecord[]>({
    queryKey: ['attendance-history', year, month],
    queryFn: () =>
      api.get<AttendanceRecord[]>(`/api/attendance/me?startDate=${startDate}&endDate=${endDate}`),
  });

  // Build a lookup: "YYYY-MM-DD" → AttendanceRecord (keyed by local check-in date)
  const recordMap = React.useMemo(() => {
    const map: Record<string, AttendanceRecord> = {};
    records?.forEach((r) => {
      const d = new Date(r.checkInAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      map[key] = r;
    });
    return map;
  }, [records]);

  const calendar = buildCalendarGrid(year, month);

  // Navigate month
  function prevMonth() {
    setSelectedDay(null);
    if (month === 0) { setYear(y => y - 1); setMonth(11); }
    else setMonth(m => m - 1);
  }
  function nextMonth() {
    setSelectedDay(null);
    if (month === 11) { setYear(y => y + 1); setMonth(0); }
    else setMonth(m => m + 1);
  }

  // Selected record
  const selectedRecord = selectedDay
    ? recordMap[padDate(year, month, selectedDay)]
    : null;

  return (
    <SafeAreaView className="flex-1 bg-gray-100" edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>

        {/* ── Month Selector ──────────────────────────────────────────── */}
        <View className="flex-row items-center justify-between mb-3">
          <TouchableOpacity
            onPress={prevMonth}
            className="p-2.5 rounded-lg bg-white shadow-sm items-center"
            style={{ minWidth: 40 }}
          >
            <Text className="text-lg text-gray-700 font-semibold">{'<'}</Text>
          </TouchableOpacity>
          <Text className="text-lg font-bold text-[#1E3A5F]">{MONTH_NAMES[month]} {year}</Text>
          <TouchableOpacity
            onPress={nextMonth}
            className="p-2.5 rounded-lg bg-white shadow-sm items-center"
            style={{ minWidth: 40 }}
          >
            <Text className="text-lg text-gray-700 font-semibold">{'>'}</Text>
          </TouchableOpacity>
        </View>

        {/* ── Manual Attendance Button ─────────────────────────────────── */}
        <TouchableOpacity
          className="bg-gray-500 rounded-xl p-3 items-center mb-4 flex-row justify-center gap-2"
          onPress={() => setShowManual(true)}
          activeOpacity={0.8}
        >
          <Plus size={16} color="#FFFFFF" />
          <Text className="text-white text-sm font-semibold">Chấm công bù</Text>
        </TouchableOpacity>

        {/* ── Calendar ────────────────────────────────────────────────── */}
        <View className="bg-white rounded-2xl p-3 mb-4 shadow-sm">
          {/* Day-of-week headers */}
          <View className="flex-row mb-1">
            {DAY_HEADERS.map((h) => (
              <View key={h} className="flex-1 items-center p-0.5">
                <Text className="text-[11px] font-semibold text-gray-400 py-1.5">{h}</Text>
              </View>
            ))}
          </View>

          {/* Weeks */}
          {isLoading ? (
            <View className="py-10 items-center">
              <ActivityIndicator color="#2563EB" />
            </View>
          ) : isError ? (
            <View className="py-10 items-center">
              <Text className="text-red-500 text-sm">Failed to load</Text>
            </View>
          ) : (
            calendar.map((week, wi) => (
              <View key={wi} className="flex-row mb-1">
                {week.map((day, di) => {
                  if (day === null) {
                    return <View key={di} className="flex-1 items-center p-0.5" />;
                  }
                  const dateKey = padDate(year, month, day);
                  const rec = recordMap[dateKey];
                  const bgColor = rec ? STATUS_COLORS[displayStatus(rec)] : STATUS_COLORS.none;
                  const isSelected = selectedDay === day;
                  const isToday =
                    day === today.getDate() &&
                    month === today.getMonth() &&
                    year === today.getFullYear();

                  return (
                    <TouchableOpacity
                      key={di}
                      className="flex-1 items-center p-0.5"
                      onPress={() => setSelectedDay(day === selectedDay ? null : day)}
                      activeOpacity={0.75}
                    >
                      <View
                        style={[
                          {
                            width: 36,
                            height: 36,
                            borderRadius: 18,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: bgColor,
                          },
                          isSelected && { borderWidth: 2, borderColor: '#1D4ED8' },
                          isToday && !rec && { borderWidth: 1, borderColor: '#9CA3AF' },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: rec ? '700' : '500',
                            color: rec ? '#FFFFFF' : '#374151',
                          }}
                        >
                          {day}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))
          )}

          {/* Legend */}
          <View className="flex-row flex-wrap mt-3 gap-2 pt-2.5 border-t border-gray-100">
            {(['on_time', 'late', 'early_leave', 'absent', 'leave', 'manual'] as DisplayStatus[]).map((s) => (
              <View key={s} className="flex-row items-center gap-1">
                <View
                  style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: STATUS_COLORS[s] }}
                />
                <Text className="text-[11px] text-gray-500">{statusLabel(s)}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ── Day Detail Card ──────────────────────────────────────────── */}
        {selectedDay && (
          <View className="bg-white rounded-2xl p-5 shadow-sm">
            <Text className="text-base font-bold text-[#1E3A5F] mb-4">
              {MONTH_NAMES[month]} {selectedDay}, {year}
            </Text>
            {selectedRecord ? (
              (() => {
                const display = displayStatus(selectedRecord);
                return (
                  <>
                    <View className="flex-row justify-between items-center py-2 border-b border-gray-50">
                      <Text className="text-sm text-gray-500">Status</Text>
                      <View
                        style={{ backgroundColor: STATUS_COLORS[display] + '33' }}
                        className="px-3 py-1 rounded-xl"
                      >
                        <Text
                          className="text-sm font-semibold"
                          style={{ color: STATUS_COLORS[display] }}
                        >
                          {statusLabel(display)}
                          {selectedRecord.isManual ? ' [Manual]' : ''}
                        </Text>
                      </View>
                    </View>
                    <View className="flex-row justify-between items-center py-2 border-b border-gray-50">
                      <Text className="text-sm text-gray-500">Check In</Text>
                      <Text className="text-sm font-semibold text-gray-900">{formatTime(selectedRecord.checkInAt)}</Text>
                    </View>
                    <View className="flex-row justify-between items-center py-2 border-b border-gray-50">
                      <Text className="text-sm text-gray-500">Check Out</Text>
                      <Text className="text-sm font-semibold text-gray-900">{formatTime(selectedRecord.checkOutAt)}</Text>
                    </View>
                    <View className="flex-row justify-between items-center py-2 border-b border-gray-50">
                      <Text className="text-sm text-gray-500">Method</Text>
                      <Text className="text-sm font-semibold text-gray-900">{selectedRecord.checkInMethod}</Text>
                    </View>
                    <View className="flex-row justify-between items-center py-2 border-b border-gray-50">
                      <Text className="text-sm text-gray-500">Total Hours</Text>
                      <Text className="text-sm font-semibold text-gray-900">{formatDuration(totalMinutes(selectedRecord))}</Text>
                    </View>
                    {selectedRecord.isManual && selectedRecord.manualReason && (
                      <View className="pt-3 gap-1">
                        <Text className="text-sm text-gray-500">Reason</Text>
                        <Text className="text-sm text-gray-700 leading-5 mt-1">{selectedRecord.manualReason}</Text>
                      </View>
                    )}
                  </>
                );
              })()
            ) : (
              <Text className="text-sm text-gray-400 text-center py-3">No attendance record for this day.</Text>
            )}
          </View>
        )}

      </ScrollView>

      {/* ── Manual Attendance Modal ──────────────────────────────────── */}
      <ManualAttendanceForm visible={showManual} onClose={() => setShowManual(false)} />
    </SafeAreaView>
  );
}
