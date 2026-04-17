import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, gte, lte } from 'drizzle-orm';
import {
  attendanceRecords,
  leaveRequests,
  reportHistory,
  reportSchedules,
  user,
} from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import {
  AttendanceStatus,
  LeaveStatus,
  ReportFormat,
  ReportPeriodType,
  ReportStatus,
} from '@smart-attendance/shared';
import type { GenerateReportInput } from '@smart-attendance/shared';
import { DATABASE_TOKEN } from '../database/database.providers';
import { EmailService } from '../notifications/email.service';

export interface EmployeeReportRow {
  userId: string;
  userName: string;
  totalDays: number;
  totalHours: number;
  lateDays: number;
  absentDays: number;
  leaveDays: number;
  onTimeStreak: number;
  fullTimeStreak: number;
}

@Injectable()
export class ReportsService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    private readonly emailService: EmailService,
  ) {}

  // ─── Generate Report ──────────────────────────────────────────────────────────

  async generateReport(options: {
    startDate: string;
    endDate: string;
    branchId?: string;
    format: ReportFormat;
  }) {
    const { startDate, endDate, branchId, format } = options;

    const reportData = await this.getReportData(startDate, endDate, branchId);

    const now = new Date();
    const id = crypto.randomUUID();

    const inserted = await this.db
      .insert(reportHistory)
      .values({
        id,
        scheduleId: null,
        periodStart: new Date(startDate),
        periodEnd: new Date(endDate),
        generatedAt: now,
        fileUrl: null,
        status: ReportStatus.SUCCESS,
        sentTo: null,
        createdAt: now,
      })
      .returning();

    const historyRecord = inserted[0];

    return {
      data: reportData,
      format,
      history: historyRecord,
    };
  }

  // ─── Get Report Data ──────────────────────────────────────────────────────────

  async getReportData(
    startDate: string,
    endDate: string,
    branchId?: string,
  ): Promise<EmployeeReportRow[]> {
    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T23:59:59.999`);

    // Build conditions for attendance records
    const attendanceConditions: ReturnType<typeof eq>[] = [
      gte(attendanceRecords.checkInAt, start),
      lte(attendanceRecords.checkInAt, end),
    ];

    if (branchId) {
      attendanceConditions.push(eq(attendanceRecords.branchId, branchId));
    }

    // Get attendance records with user info
    const records = await this.db
      .select({
        attendance: attendanceRecords,
        user: {
          id: user.id,
          name: user.name,
        },
      })
      .from(attendanceRecords)
      .innerJoin(user, eq(attendanceRecords.userId, user.id))
      .where(and(...attendanceConditions))
      .limit(100000);

    // Get leave requests for the period
    const leaveConditions: ReturnType<typeof eq>[] = [
      eq(leaveRequests.status, LeaveStatus.APPROVED),
      lte(leaveRequests.startDate, endDate),
      gte(leaveRequests.endDate, startDate),
    ];

    const leaves = await this.db
      .select()
      .from(leaveRequests)
      .where(and(...leaveConditions))
      .limit(10000);

    // Build per-user leave days map
    const leaveDaysMap = new Map<string, number>();
    for (const leave of leaves) {
      const leaveStart = new Date(leave.startDate > startDate ? leave.startDate : startDate);
      const leaveEnd = new Date(leave.endDate < endDate ? leave.endDate : endDate);
      const days = Math.round((leaveEnd.getTime() - leaveStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      const existing = leaveDaysMap.get(leave.userId) ?? 0;
      leaveDaysMap.set(leave.userId, existing + days);
    }

    // Aggregate attendance per user
    const userMap = new Map<string, {
      name: string;
      records: typeof records[number]['attendance'][];
    }>();

    for (const row of records) {
      const existing = userMap.get(row.user.id);
      if (existing) {
        existing.records.push(row.attendance);
      } else {
        userMap.set(row.user.id, {
          name: row.user.name,
          records: [row.attendance],
        });
      }
    }

    const result: EmployeeReportRow[] = [];

    for (const [userId, { name, records: userRecords }] of userMap) {
      let totalHours = 0;
      let lateDays = 0;
      let absentDays = 0;
      let onTimeStreak = 0;
      let fullTimeStreak = 0;
      let currentOnTimeStreak = 0;
      let currentFullTimeStreak = 0;

      // Sort records by date
      const sorted = [...userRecords].sort(
        (a, b) => a.checkInAt.getTime() - b.checkInAt.getTime(),
      );

      for (const rec of sorted) {
        if (rec.status === AttendanceStatus.ABSENT) {
          absentDays++;
          currentOnTimeStreak = 0;
          currentFullTimeStreak = 0;
          continue;
        }

        if (rec.status === AttendanceStatus.LATE) {
          lateDays++;
          currentOnTimeStreak = 0;
        } else {
          // ON_TIME or EARLY_LEAVE counts as on-time check-in
          currentOnTimeStreak++;
          if (currentOnTimeStreak > onTimeStreak) {
            onTimeStreak = currentOnTimeStreak;
          }
        }

        if (rec.checkOutAt) {
          const hours = (rec.checkOutAt.getTime() - rec.checkInAt.getTime()) / (1000 * 60 * 60);
          totalHours += hours;

          // Full-time: 8+ hours and on-time
          if (hours >= 8 && rec.status !== AttendanceStatus.LATE) {
            currentFullTimeStreak++;
            if (currentFullTimeStreak > fullTimeStreak) {
              fullTimeStreak = currentFullTimeStreak;
            }
          } else {
            currentFullTimeStreak = 0;
          }
        } else {
          currentFullTimeStreak = 0;
        }
      }

      const totalDays = sorted.filter((r) => r.status !== AttendanceStatus.ABSENT).length;

      result.push({
        userId,
        userName: name,
        totalDays,
        totalHours: Math.round(totalHours * 100) / 100,
        lateDays,
        absentDays,
        leaveDays: leaveDaysMap.get(userId) ?? 0,
        onTimeStreak,
        fullTimeStreak,
      });
    }

    return result;
  }

  // ─── Get Report History ───────────────────────────────────────────────────────

  async getHistory(options: { cursor?: string; limit?: number }) {
    const limit = options.limit ?? 20;
    const fetchLimit = limit + 1;

    const conditions: ReturnType<typeof eq>[] = [];

    if (options.cursor) {
      conditions.push(lte(reportHistory.createdAt, new Date(options.cursor)));
    }

    const rows = await this.db
      .select()
      .from(reportHistory)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(reportHistory.createdAt)
      .limit(fetchLimit);

    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? data[data.length - 1].createdAt.toISOString() : null;

    return { data, meta: { cursor: nextCursor, hasMore } };
  }

  // ─── Get History By Id ────────────────────────────────────────────────────────

  async getHistoryById(id: string) {
    const found = await this.db
      .select()
      .from(reportHistory)
      .where(eq(reportHistory.id, id))
      .limit(1);

    return found[0] ?? null;
  }

  // ─── Generate From Schedule ───────────────────────────────────────────────────

  async generateFromSchedule(scheduleId: string) {
    // 1. Fetch the schedule
    const found = await this.db
      .select()
      .from(reportSchedules)
      .where(eq(reportSchedules.id, scheduleId))
      .limit(1);

    const schedule = found[0];
    if (!schedule) {
      throw new NotFoundException(`Report schedule with id "${scheduleId}" not found`);
    }

    // 2. Calculate period start/end based on periodType + cutoffConfig
    const now = new Date();
    const { startDate, endDate } = this.calculatePeriodDates(schedule.periodType as ReportPeriodType, now);

    // 3. Generate the report
    const reportData = await this.getReportData(
      startDate,
      endDate,
      schedule.branchId ?? undefined,
    );

    const reportId = crypto.randomUUID();
    const inserted = await this.db
      .insert(reportHistory)
      .values({
        id: reportId,
        scheduleId,
        periodStart: new Date(startDate),
        periodEnd: new Date(endDate),
        generatedAt: now,
        fileUrl: null,
        status: ReportStatus.SUCCESS,
        sentTo: schedule.recipients,
        createdAt: now,
      })
      .returning();

    // Send email to recipients if any
    if (schedule.recipients && schedule.recipients.length > 0) {
      await this.emailService.sendReportEmail(
        schedule.recipients,
        `Attendance Report: ${startDate} - ${endDate}`,
        { periodStart: startDate, periodEnd: endDate, records: reportData },
      );
    }

    return {
      data: reportData,
      format: schedule.format,
      history: inserted[0],
    };
  }

  // ─── Calculate Period Dates ───────────────────────────────────────────────────

  private calculatePeriodDates(
    periodType: ReportPeriodType,
    now: Date,
  ): { startDate: string; endDate: string } {
    const toDateStr = (d: Date) => d.toISOString().split('T')[0];

    switch (periodType) {
      case ReportPeriodType.WEEKLY: {
        // Previous week: Mon–Sun
        const dayOfWeek = now.getDay(); // 0 = Sunday
        const daysToLastMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        const thisMonday = new Date(now);
        thisMonday.setDate(now.getDate() - daysToLastMonday);

        const lastMonday = new Date(thisMonday);
        lastMonday.setDate(thisMonday.getDate() - 7);
        const lastSunday = new Date(lastMonday);
        lastSunday.setDate(lastMonday.getDate() + 6);

        return { startDate: toDateStr(lastMonday), endDate: toDateStr(lastSunday) };
      }

      case ReportPeriodType.MONTHLY: {
        // Previous month
        const year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
        const month = now.getMonth() === 0 ? 12 : now.getMonth(); // 1-based
        const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
        const lastDay = new Date(year, month, 0).getDate();
        const endDate = `${year}-${String(month).padStart(2, '0')}-${lastDay}`;
        return { startDate, endDate };
      }

      case ReportPeriodType.QUARTERLY: {
        // Previous quarter
        const currentQuarter = Math.floor(now.getMonth() / 3); // 0-based quarter
        const prevQuarter = currentQuarter === 0 ? 3 : currentQuarter - 1;
        const prevQuarterYear = currentQuarter === 0 ? now.getFullYear() - 1 : now.getFullYear();
        const startMonth = prevQuarter * 3 + 1; // 1-based
        const endMonth = startMonth + 2;
        const startDate = `${prevQuarterYear}-${String(startMonth).padStart(2, '0')}-01`;
        const lastDay = new Date(prevQuarterYear, endMonth, 0).getDate();
        const endDate = `${prevQuarterYear}-${String(endMonth).padStart(2, '0')}-${lastDay}`;
        return { startDate, endDate };
      }

      case ReportPeriodType.YEARLY: {
        // Previous year
        const prevYear = now.getFullYear() - 1;
        return { startDate: `${prevYear}-01-01`, endDate: `${prevYear}-12-31` };
      }

      default:
        return {
          startDate: toDateStr(new Date(now.getFullYear(), now.getMonth(), 1)),
          endDate: toDateStr(now),
        };
    }
  }
}
