import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, lte } from 'drizzle-orm';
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
import { StreakService } from './streak.service';

// ─── Badge Definitions ────────────────────────────────────────────────────────

export type Badge = {
  id: string;
  name: string;
  type: string;
  threshold: number;
  earnedAt: Date;
};

const BADGE_DEFINITIONS = [
  { id: 'on-time-7', name: '7-day On-time', type: 'on_time', threshold: 7 },
  { id: 'on-time-30', name: '30-day On-time', type: 'on_time', threshold: 30 },
  { id: 'on-time-90', name: '90-day On-time', type: 'on_time', threshold: 90 },
  { id: 'full-time-7', name: '7-day Full-time', type: 'full_time', threshold: 7 },
  { id: 'full-time-30', name: '30-day Full-time', type: 'full_time', threshold: 30 },
  {
    id: 'perfect-month',
    name: 'Perfect Month',
    type: 'perfect_month',
    threshold: 0,
  },
] as const;

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Convert "HH:MM" to minutes since midnight */
function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Extract minutes-since-midnight from a Date (local time) */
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

// ─── Service ─────────────────────────────────────────────────────────────────

@Injectable()
export class BadgesService {
  constructor(
    private readonly streakService: StreakService,
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  async checkBadges(userId: string, branchId: string): Promise<Badge[]> {
    const streak = await this.streakService.calculateStreak(userId, branchId);
    const earned: Badge[] = [];
    const now = new Date();

    for (const def of BADGE_DEFINITIONS) {
      if (def.type === 'on_time' && streak.onTimeStreak >= def.threshold) {
        earned.push({ ...def, earnedAt: now });
      }

      if (def.type === 'full_time' && streak.fullTimeStreak >= def.threshold) {
        earned.push({ ...def, earnedAt: now });
      }

      if (def.type === 'perfect_month') {
        const isPerfect = await this.checkPerfectMonth(userId, branchId);
        if (isPerfect) {
          earned.push({ ...def, earnedAt: now });
        }
      }
    }

    return earned;
  }

  /**
   * Check whether the user achieved Perfect Month for the given yearMonth
   * (defaults to the previous calendar month, since you can only earn the badge
   * after the month has fully ended).
   *
   * Perfect Month = every required working day in the month had:
   *   - check-in ≤ scheduled check-in time
   *   - check-out ≥ scheduled check-out time
   *
   * Days that do NOT break the streak:
   *   - Regular day-off (schedule is null / undefined)
   *   - Public holidays or branch-off special days
   *   - Approved paid leave (annual / sick / personal)
   *   - Bonus Round special days with no attendance (optional attendance)
   *
   * Days that DO break the streak (return false immediately):
   *   - Attendance record missing on a required work day
   *   - Check-in after scheduled time or check-out before scheduled time
   *   - Unpaid leave
   *   - All Hands special day with no attendance
   */
  async checkPerfectMonth(
    userId: string,
    branchId: string,
    yearMonth?: string,
  ): Promise<boolean> {
    // Determine the month to evaluate (default: previous month)
    const now = new Date();
    let year: number;
    let month: number; // 1-based

    if (yearMonth) {
      [year, month] = yearMonth.split('-').map(Number);
    } else {
      // Previous month
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      year = prev.getFullYear();
      month = prev.getMonth() + 1;
    }

    const monthStr = String(month).padStart(2, '0');
    const firstDay = `${year}-${monthStr}-01`;
    const daysInMonth = new Date(year, month, 0).getDate();
    const lastDay = `${year}-${monthStr}-${String(daysInMonth).padStart(2, '0')}`;

    // Bulk-fetch all data for the month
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
            gte(attendanceRecords.checkInAt, new Date(`${firstDay}T00:00:00`)),
            lte(attendanceRecords.checkInAt, new Date(`${lastDay}T23:59:59`)),
          ),
        ),

      this.db
        .select()
        .from(leaveRequests)
        .where(
          and(
            eq(leaveRequests.userId, userId),
            eq(leaveRequests.status, LeaveStatus.APPROVED),
            lte(leaveRequests.startDate, lastDay),
            gte(leaveRequests.endDate, firstDay),
          ),
        ),

      this.db
        .select()
        .from(specialDays)
        .where(
          and(
            gte(specialDays.date, firstDay),
            lte(specialDays.date, lastDay),
          ),
        ),
    ]);

    if (!branch) return false;

    const workSchedule: WorkSchedule = branch.workSchedule;

    // Index records by date (non-manual only, keep first if multiple)
    const recordsByDate = new Map<string, typeof records[number]>();
    for (const rec of records) {
      if (rec.isManual) continue;
      const dateStr = formatDate(rec.checkInAt);
      if (!recordsByDate.has(dateStr)) {
        recordsByDate.set(dateStr, rec);
      }
    }

    // Index special days by date
    const specialsByDate = new Map<string, typeof specials[number][]>();
    for (const sd of specials) {
      if (!specialsByDate.has(sd.date)) specialsByDate.set(sd.date, []);
      specialsByDate.get(sd.date)!.push(sd);
    }

    // Walk every calendar day in the month
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${monthStr}-${String(d).padStart(2, '0')}`;
      const date = new Date(`${dateStr}T00:00:00`);
      const dayKey = dayKeyOf(date);
      const schedule: DaySchedule = workSchedule[dayKey] ?? null;

      // Get relevant special days for this branch
      const daySpecials = this.getRelevantSpecials(
        specialsByDate.get(dateStr),
        branchId,
      );

      // ── Step 1: Check if it's a holiday or branch-off ──────────────────────
      const isHolidayOrBranchOff = daySpecials.some(
        (s) =>
          s.type === SpecialDayType.HOLIDAY ||
          s.type === SpecialDayType.BRANCH_OFF,
      );
      if (isHolidayOrBranchOff) continue;

      // ── Step 2: Regular day off (no schedule) ─────────────────────────────
      if (!schedule) {
        // Unless it's an EXTRA_WORK or ALL_HANDS day
        const extraWork = daySpecials.find(
          (s) => s.type === SpecialDayType.EXTRA_WORK,
        );
        if (!extraWork) continue;

        // Extra work on a day-off: apply streak mode logic
        const mode = extraWork.streakMode;
        if (mode === StreakMode.CHILL_DAY) continue;

        const record = recordsByDate.get(dateStr);

        if (mode === StreakMode.BONUS_ROUND) {
          // Optional attendance – no attendance is fine
          if (!record) continue;
          const sched = extraWork.customSchedule ?? null;
          if (!sched) continue;
          if (!this.evaluateFullAttendance(record, sched)) return false;
          continue;
        }

        if (mode === StreakMode.ALL_HANDS) {
          // Mandatory attendance
          if (!record) return false;
          const sched = extraWork.customSchedule ?? null;
          if (!sched) return false;
          if (!this.evaluateFullAttendance(record, sched)) return false;
          continue;
        }

        // Default extra work day (no mode): treat as required
        if (!record) return false;
        const sched = extraWork.customSchedule ?? null;
        if (!sched) return false;
        if (!this.evaluateFullAttendance(record, sched)) return false;
        continue;
      }

      // ── Step 3: Check special day overrides on a regular work day ─────────
      const extraWork = daySpecials.find(
        (s) => s.type === SpecialDayType.EXTRA_WORK,
      );

      const effectiveSchedule = extraWork?.customSchedule ?? schedule;

      if (extraWork) {
        const mode = extraWork.streakMode;
        if (mode === StreakMode.CHILL_DAY) continue;

        const record = recordsByDate.get(dateStr);

        if (mode === StreakMode.BONUS_ROUND) {
          if (!record) continue;
          if (!this.evaluateFullAttendance(record, effectiveSchedule)) return false;
          continue;
        }

        // ALL_HANDS or unspecified: mandatory
        if (!record) return false;
        if (!this.evaluateFullAttendance(record, effectiveSchedule)) return false;
        continue;
      }

      // ── Step 4: Check approved leave ──────────────────────────────────────
      const leave = leaves.find(
        (l) => l.startDate <= dateStr && l.endDate >= dateStr,
      ) ?? null;

      if (leave) {
        if (
          leave.type === LeaveType.UNPAID
        ) {
          return false; // Unpaid leave breaks Perfect Month
        }
        // Approved paid leave (annual/sick/personal) – skip day
        continue;
      }

      // ── Step 5: Require attendance with on-time check-in AND full-time ────
      const record = recordsByDate.get(dateStr);
      if (!record) return false;
      if (!this.evaluateFullAttendance(record, schedule)) return false;
    }

    return true;
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────────

  private getRelevantSpecials(
    specials: { type: string; scope: string; branchId: string | null; streakMode: string | null; customSchedule?: DaySchedule }[] | undefined,
    branchId: string,
  ) {
    if (!specials) return [];
    return specials.filter(
      (s) => s.scope === 'system' || s.branchId === branchId,
    );
  }

  /**
   * Returns true if the record has on-time check-in AND full-time check-out
   * relative to the given schedule.
   */
  private evaluateFullAttendance(
    record: { checkInAt: Date; checkOutAt: Date | null },
    schedule: DaySchedule,
  ): boolean {
    if (!schedule) return false;
    const scheduledCheckIn = timeToMinutes(schedule.check_in);
    const scheduledCheckOut = timeToMinutes(schedule.check_out);
    const actualCheckIn = dateToTimeMinutes(record.checkInAt);

    if (actualCheckIn > scheduledCheckIn) return false; // Late

    if (!record.checkOutAt) return false; // No check-out
    const actualCheckOut = dateToTimeMinutes(record.checkOutAt);
    return actualCheckOut >= scheduledCheckOut;
  }
}
