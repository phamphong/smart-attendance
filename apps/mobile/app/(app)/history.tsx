import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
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
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>

        {/* ── Month Selector ──────────────────────────────────────────── */}
        <View style={styles.monthSelector}>
          <TouchableOpacity onPress={prevMonth} style={styles.arrowBtn}>
            <Text style={styles.arrowText}>{'<'}</Text>
          </TouchableOpacity>
          <Text style={styles.monthLabel}>{MONTH_NAMES[month]} {year}</Text>
          <TouchableOpacity onPress={nextMonth} style={styles.arrowBtn}>
            <Text style={styles.arrowText}>{'>'}</Text>
          </TouchableOpacity>
        </View>

        {/* ── Manual Attendance Button ─────────────────────────────────── */}
        <TouchableOpacity style={styles.manualBtn} onPress={() => setShowManual(true)} activeOpacity={0.8}>
          <Text style={styles.manualBtnText}>+ Chấm công bù</Text>
        </TouchableOpacity>

        {/* ── Calendar ────────────────────────────────────────────────── */}
        <View style={styles.calendarCard}>
          {/* Day-of-week headers */}
          <View style={styles.calendarRow}>
            {DAY_HEADERS.map((h) => (
              <View key={h} style={styles.calendarCell}>
                <Text style={styles.dayHeader}>{h}</Text>
              </View>
            ))}
          </View>

          {/* Weeks */}
          {isLoading ? (
            <View style={styles.calendarLoading}>
              <ActivityIndicator color="#2563EB" />
            </View>
          ) : isError ? (
            <View style={styles.calendarLoading}>
              <Text style={styles.errorText}>Failed to load</Text>
            </View>
          ) : (
            calendar.map((week, wi) => (
              <View key={wi} style={styles.calendarRow}>
                {week.map((day, di) => {
                  if (day === null) {
                    return <View key={di} style={styles.calendarCell} />;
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
                      style={styles.calendarCell}
                      onPress={() => setSelectedDay(day === selectedDay ? null : day)}
                      activeOpacity={0.75}
                    >
                      <View
                        style={[
                          styles.dayCell,
                          { backgroundColor: bgColor },
                          isSelected && styles.dayCellSelected,
                          isToday && !rec && styles.dayCellToday,
                        ]}
                      >
                        <Text style={[styles.dayNumber, rec && styles.dayNumberLight]}>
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
          <View style={styles.legend}>
            {(['on_time', 'late', 'early_leave', 'absent', 'leave', 'manual'] as DisplayStatus[]).map((s) => (
              <View key={s} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: STATUS_COLORS[s] }]} />
                <Text style={styles.legendLabel}>{statusLabel(s)}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ── Day Detail Card ──────────────────────────────────────────── */}
        {selectedDay && (
          <View style={styles.detailCard}>
            <Text style={styles.detailDate}>
              {MONTH_NAMES[month]} {selectedDay}, {year}
            </Text>
            {selectedRecord ? (
              (() => {
                const display = displayStatus(selectedRecord);
                return (
                  <>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Status</Text>
                      <View style={[styles.statusPill, { backgroundColor: STATUS_COLORS[display] + '33' }]}>
                        <Text style={[styles.statusPillText, { color: STATUS_COLORS[display] }]}>
                          {statusLabel(display)}
                          {selectedRecord.isManual ? ' [Manual]' : ''}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Check In</Text>
                      <Text style={styles.detailValue}>{formatTime(selectedRecord.checkInAt)}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Check Out</Text>
                      <Text style={styles.detailValue}>{formatTime(selectedRecord.checkOutAt)}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Method</Text>
                      <Text style={styles.detailValue}>{selectedRecord.checkInMethod}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Total Hours</Text>
                      <Text style={styles.detailValue}>{formatDuration(totalMinutes(selectedRecord))}</Text>
                    </View>
                    {selectedRecord.isManual && selectedRecord.manualReason && (
                      <View style={styles.detailReasonWrap}>
                        <Text style={styles.detailLabel}>Reason</Text>
                        <Text style={styles.detailReason}>{selectedRecord.manualReason}</Text>
                      </View>
                    )}
                  </>
                );
              })()
            ) : (
              <Text style={styles.noData}>No attendance record for this day.</Text>
            )}
          </View>
        )}

      </ScrollView>

      {/* ── Manual Attendance Modal ──────────────────────────────────── */}
      <ManualAttendanceForm visible={showManual} onClose={() => setShowManual(false)} />
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F3F4F6' },
  container: { padding: 16, paddingBottom: 40 },

  // Month selector
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  arrowBtn: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
    minWidth: 40,
    alignItems: 'center',
  },
  arrowText: { fontSize: 18, color: '#374151', fontWeight: '600' },
  monthLabel: { fontSize: 18, fontWeight: '700', color: '#1E3A5F' },

  // Manual attendance button
  manualBtn: {
    backgroundColor: '#6b7280',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    marginBottom: 16,
  },
  manualBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },

  // Calendar
  calendarCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 3,
  },
  calendarRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  calendarCell: {
    flex: 1,
    alignItems: 'center',
    padding: 2,
  },
  dayHeader: {
    fontSize: 11,
    fontWeight: '600',
    color: '#9CA3AF',
    paddingVertical: 6,
  },
  dayCell: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellSelected: {
    borderWidth: 2,
    borderColor: '#1D4ED8',
  },
  dayCellToday: {
    borderWidth: 1,
    borderColor: '#9CA3AF',
  },
  dayNumber: {
    fontSize: 13,
    fontWeight: '500',
    color: '#374151',
  },
  dayNumberLight: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  calendarLoading: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  errorText: { color: '#EF4444', fontSize: 14 },

  // Legend
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { fontSize: 11, color: '#6B7280' },

  // Detail card
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 3,
  },
  detailDate: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E3A5F',
    marginBottom: 16,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F9FAFB',
  },
  detailLabel: { fontSize: 13, color: '#6B7280' },
  detailValue: { fontSize: 14, fontWeight: '600', color: '#111827' },
  statusPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusPillText: { fontSize: 13, fontWeight: '600' },
  detailReasonWrap: {
    paddingTop: 12,
    gap: 4,
  },
  detailReason: {
    fontSize: 14,
    color: '#374151',
    lineHeight: 20,
    marginTop: 4,
  },
  noData: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    paddingVertical: 12,
  },
});
