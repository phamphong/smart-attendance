import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, lte, desc } from 'drizzle-orm';
import {
  attendanceRecords,
  leaveRequests,
  specialDays,
  branches,
} from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import type { DaySchedule, WorkSchedule } from '@smart-attendance/db';
import {
  LeaveType,
  LeaveStatus,
  SpecialDayType,
  StreakMode,
} from '@smart-attendance/shared';
import { DATABASE_TOKEN } from '../database/database.providers';

// ─── Helpers ────────────────────────────────────────────────────────────────────

/** Convert "HH:MM" to minutes since midnight */
function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Extract "HH:MM" from a Date (local time) */
function dateToTimeMinutes(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

/** Format a Date as "YYYY-MM-DD" (local) */
function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Get the day-of-week key used in WorkSchedule ("monday", "tuesday", ...) */
const DAY_KEYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

function dayKeyOf(date: Date): string {
  return DAY_KEYS[date.getDay()];
}

/** Subtract one day from a Date, returning a new Date */
function prevDay(d: Date): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() - 1);
  return copy;
}

// ─── Service ────────────────────────────────────────────────────────────────────

@Injectable()
export class StreakService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  async calculateStreak(
    userId: string,
    branchId: string,
    fromDate?: string,
  ): Promise<{ onTimeStreak: number; fullTimeStreak: number }> {
    const startDate = fromDate ? new Date(fromDate + 'T00:00:00') : new Date();
    const lookbackDate = new Date(startDate);
    lookbackDate.setDate(lookbackDate.getDate() - 90);

    const fromStr = formatDate(startDate);
    const lookbackStr = formatDate(lookbackDate);

    // Bulk-fetch data for the 90-day window
    const [branch, records, leaves, specials] = await Promise.all([
      this.db
        .select()
        .from(branches)
        .where(eq(branches.id, branchId))
        .then((r) => r[0]),

      this.db
        .select()
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.userId, userId),
            eq(attendanceRecords.branchId, branchId),
            gte(attendanceRecords.checkInAt, new Date(lookbackStr + 'T00:00:00')),
            lte(attendanceRecords.checkInAt, new Date(fromStr + 'T23:59:59')),
          ),
        )
        .orderBy(desc(attendanceRecords.checkInAt)),

      this.db
        .select()
        .from(leaveRequests)
        .where(
          and(
            eq(leaveRequests.userId, userId),
            eq(leaveRequests.status, LeaveStatus.APPROVED),
            lte(leaveRequests.startDate, fromStr),
            gte(leaveRequests.endDate, lookbackStr),
          ),
        ),

      this.db
        .select()
        .from(specialDays)
        .where(
          and(
            gte(specialDays.date, lookbackStr),
            lte(specialDays.date, fromStr),
          ),
        ),
    ]);

    if (!branch) {
      return { onTimeStreak: 0, fullTimeStreak: 0 };
    }

    const workSchedule: WorkSchedule = branch.workSchedule;

    // Index records by date string (exclude manual)
    const recordsByDate = new Map<string, typeof records[number]>();
    for (const rec of records) {
      if (rec.isManual) continue;
      const dateStr = formatDate(rec.checkInAt);
      // Keep the first (latest by desc order if multiple) non-manual record
      if (!recordsByDate.has(dateStr)) {
        recordsByDate.set(dateStr, rec);
      }
    }

    // Index leaves: for each date in range, find applicable leave
    // We'll check on-the-fly since leave spans multiple dates

    // Index special days by date+scope
    const specialsByDate = new Map<string, typeof specials[number][]>();
    for (const sd of specials) {
      const key = sd.date;
      if (!specialsByDate.has(key)) specialsByDate.set(key, []);
      specialsByDate.get(key)!.push(sd);
    }

    // Walk backwards
    let onTimeStreak = 0;
    let fullTimeStreak = 0;
    let onTimeBroken = false;
    let fullTimeBroken = false;
    let cursor = new Date(startDate);

    for (let i = 0; i < 90; i++) {
      if (onTimeBroken) break;

      const dateStr = formatDate(cursor);
      const dayKey = dayKeyOf(cursor);
      const schedule: DaySchedule = workSchedule[dayKey] ?? null;

      // Step a: Regular day off
      if (!schedule) {
        // Check if there's a special day that makes this an extra work day
        const daySpecials = this.getRelevantSpecials(
          specialsByDate.get(dateStr),
          branchId,
        );
        const extraWork = daySpecials.find(
          (s) => s.type === SpecialDayType.EXTRA_WORK,
        );

        if (!extraWork) {
          // Regular day off, skip
          cursor = prevDay(cursor);
          continue;
        }

        // It's an extra work day on a normally-off day - handle via special day logic below
        const result = this.handleExtraWork(
          extraWork,
          recordsByDate.get(dateStr),
          extraWork.customSchedule ?? null,
        );
        if (result === 'skip') {
          cursor = prevDay(cursor);
          continue;
        }
        if (result === 'reset') {
          onTimeBroken = true;
          fullTimeBroken = true;
          onTimeStreak = 0;
          fullTimeStreak = 0;
          break;
        }
        // result is { onTime, fullTime }
        if (!result.onTime) {
          onTimeBroken = true;
          fullTimeBroken = true;
          onTimeStreak = 0;
          fullTimeStreak = 0;
          break;
        }
        onTimeStreak++;
        if (!fullTimeBroken && result.fullTime) {
          fullTimeStreak++;
        } else {
          fullTimeBroken = true;
        }
        cursor = prevDay(cursor);
        continue;
      }

      // Step b: Check special days
      const daySpecials = this.getRelevantSpecials(
        specialsByDate.get(dateStr),
        branchId,
      );

      const holiday = daySpecials.find(
        (s) =>
          s.type === SpecialDayType.HOLIDAY ||
          s.type === SpecialDayType.BRANCH_OFF,
      );
      if (holiday) {
        cursor = prevDay(cursor);
        continue;
      }

      const extraWork = daySpecials.find(
        (s) => s.type === SpecialDayType.EXTRA_WORK,
      );
      if (extraWork) {
        const effectiveSchedule = extraWork.customSchedule ?? schedule;
        const result = this.handleExtraWork(
          extraWork,
          recordsByDate.get(dateStr),
          effectiveSchedule,
        );
        if (result === 'skip') {
          cursor = prevDay(cursor);
          continue;
        }
        if (result === 'reset') {
          onTimeBroken = true;
          fullTimeBroken = true;
          onTimeStreak = 0;
          fullTimeStreak = 0;
          break;
        }
        if (!result.onTime) {
          onTimeBroken = true;
          fullTimeBroken = true;
          onTimeStreak = 0;
          fullTimeStreak = 0;
          break;
        }
        onTimeStreak++;
        if (!fullTimeBroken && result.fullTime) {
          fullTimeStreak++;
        } else {
          fullTimeBroken = true;
        }
        cursor = prevDay(cursor);
        continue;
      }

      // Step c: Check approved leave
      const leave = this.findLeaveForDate(leaves, dateStr);
      if (leave) {
        if (leave.type === LeaveType.UNPAID) {
          // Reset both
          onTimeBroken = true;
          fullTimeBroken = true;
          onTimeStreak = 0;
          fullTimeStreak = 0;
          break;
        }
        // Paid leave - keep streak (don't increment, don't reset)
        cursor = prevDay(cursor);
        continue;
      }

      // Step d: Check attendance record
      const record = recordsByDate.get(dateStr);
      if (!record) {
        // Absent
        onTimeBroken = true;
        fullTimeBroken = true;
        onTimeStreak = 0;
        fullTimeStreak = 0;
        break;
      }

      const { onTime, fullTime } = this.evaluateRecord(record, schedule);
      if (!onTime) {
        // Late
        onTimeBroken = true;
        fullTimeBroken = true;
        onTimeStreak = 0;
        fullTimeStreak = 0;
        break;
      }

      onTimeStreak++;
      if (!fullTimeBroken && fullTime) {
        fullTimeStreak++;
      } else {
        fullTimeBroken = true;
      }

      cursor = prevDay(cursor);
    }

    return { onTimeStreak, fullTimeStreak };
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────────

  private getRelevantSpecials(
    specials:
      | {
          type: string;
          scope: string;
          branchId: string | null;
          streakMode: string | null;
          customSchedule?: DaySchedule | null;
        }[]
      | undefined,
    branchId: string,
  ) {
    if (!specials) return [];
    return specials.filter(
      (s) => s.scope === 'system' || s.branchId === branchId,
    );
  }

  private handleExtraWork(
    special: { streakMode: string | null },
    record: { checkInAt: Date; checkOutAt: Date | null; isManual: boolean } | undefined,
    schedule: DaySchedule,
  ): 'skip' | 'reset' | { onTime: boolean; fullTime: boolean } {
    const mode = special.streakMode;

    if (mode === StreakMode.CHILL_DAY) {
      return 'skip';
    }

    // Filter out manual records
    const effectiveRecord = record && !record.isManual ? record : undefined;

    if (mode === StreakMode.BONUS_ROUND) {
      if (!effectiveRecord) return 'skip';
      if (!schedule) return 'skip';
      return this.evaluateRecord(effectiveRecord, schedule);
    }

    if (mode === StreakMode.ALL_HANDS) {
      if (!effectiveRecord) return 'reset';
      if (!schedule) return 'reset';
      return this.evaluateRecord(effectiveRecord, schedule);
    }

    // No streak mode specified, treat as regular working day
    if (!effectiveRecord) return 'reset';
    if (!schedule) return 'skip';
    return this.evaluateRecord(effectiveRecord, schedule);
  }

  private evaluateRecord(
    record: { checkInAt: Date; checkOutAt: Date | null },
    schedule: DaySchedule,
  ): { onTime: boolean; fullTime: boolean } {
    if (!schedule) {
      return { onTime: false, fullTime: false };
    }

    const scheduledCheckIn = timeToMinutes(schedule.check_in);
    const scheduledCheckOut = timeToMinutes(schedule.check_out);
    const actualCheckIn = dateToTimeMinutes(record.checkInAt);

    const onTime = actualCheckIn <= scheduledCheckIn;

    let fullTime = false;
    if (onTime && record.checkOutAt) {
      const actualCheckOut = dateToTimeMinutes(record.checkOutAt);
      fullTime = actualCheckOut >= scheduledCheckOut;
    }

    return { onTime, fullTime };
  }

  private findLeaveForDate(
    leaves: { startDate: string; endDate: string; type: string; status: string }[],
    dateStr: string,
  ) {
    return leaves.find(
      (l) => l.startDate <= dateStr && l.endDate >= dateStr,
    ) ?? null;
  }
}
