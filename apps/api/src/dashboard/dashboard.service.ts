import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { attendanceRecords, branches, dashboardLayouts } from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import { AttendanceStatus, DashboardBreakpoint } from '@smart-attendance/shared';
import { DATABASE_TOKEN } from '../database/database.providers';

@Injectable()
export class DashboardService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  // ─── Today Summary ────────────────────────────────────────────────────────────

  async getTodaySummary(branchId?: string) {
    const { startOfDay, endOfDay } = this.getTodayBounds();

    const conditions = [
      gte(attendanceRecords.checkInAt, startOfDay),
      lt(attendanceRecords.checkInAt, endOfDay),
    ];

    if (branchId) {
      conditions.push(eq(attendanceRecords.branchId, branchId));
    }

    const records = await this.db
      .select()
      .from(attendanceRecords)
      .where(and(...conditions));

    let present = 0;
    let onTime = 0;
    let late = 0;
    let absent = 0;
    let overtime = 0;

    for (const record of records) {
      if (record.status === AttendanceStatus.ABSENT) {
        absent++;
      } else {
        present++;
        if (record.status === AttendanceStatus.ON_TIME || record.status === AttendanceStatus.EARLY_LEAVE) {
          onTime++;
        } else if (record.status === AttendanceStatus.LATE) {
          late++;
        }
        // Count overtime: checked out and stayed beyond scheduled time
        if (record.checkOutAt) {
          overtime++;
        }
      }
    }

    const totalEmployees = records.length;

    return { totalEmployees, present, onTime, late, absent, overtime };
  }

  // ─── Trend ────────────────────────────────────────────────────────────────────

  async getTrend(branchId?: string, period: 'week' | 'month' = 'week') {
    const days = period === 'week' ? 7 : 30;
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1), 0, 0, 0, 0);
    const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const conditions = [
      gte(attendanceRecords.checkInAt, startDate),
      lt(attendanceRecords.checkInAt, endDate),
    ];

    if (branchId) {
      conditions.push(eq(attendanceRecords.branchId, branchId));
    }

    const records = await this.db
      .select()
      .from(attendanceRecords)
      .where(and(...conditions));

    // Build one object per day: { date, present, late, absent, total }
    // - present = people who checked in on time
    // - late = people who checked in late
    // - absent = people who didn't check in
    // - total = present + late + absent (total expected employees for that day)
    const trend: Array<{
      date: string;
      present: number;
      late: number;
      absent: number;
      total: number;
    }> = [];

    for (let i = 0; i < days; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1 - i));
      const dateStr = this.toLocalDateString(d);

      const dayRecords = records.filter(
        (r) => this.toLocalDateString(r.checkInAt) === dateStr,
      );

      let present = 0;
      let late = 0;
      let absent = 0;

      for (const r of dayRecords) {
        if (r.status === AttendanceStatus.ABSENT) {
          absent++;
        } else if (r.status === AttendanceStatus.LATE) {
          late++;
        } else {
          present++;
        }
      }

      trend.push({
        date: dateStr,
        present,
        late,
        absent,
        total: present + late + absent,
      });
    }

    return trend;
  }

  // ─── Branch Comparison ────────────────────────────────────────────────────────

  async getBranchComparison() {
    const { startOfDay, endOfDay } = this.getTodayBounds();

    const allBranches = await this.db.select().from(branches);

    const records = await this.db
      .select()
      .from(attendanceRecords)
      .where(
        and(
          gte(attendanceRecords.checkInAt, startOfDay),
          lt(attendanceRecords.checkInAt, endOfDay),
        ),
      );

    return allBranches.map((branch) => {
      const branchRecords = records.filter((r) => r.branchId === branch.id);

      let onTime = 0;
      let late = 0;
      let absent = 0;

      for (const r of branchRecords) {
        if (r.status === AttendanceStatus.ABSENT) {
          absent++;
        } else if (r.status === AttendanceStatus.LATE) {
          late++;
        } else {
          onTime++;
        }
      }

      return {
        branchId: branch.id,
        branchName: branch.name,
        onTime,
        late,
        absent,
        total: branchRecords.length,
      };
    });
  }

  // ─── Top Branches ─────────────────────────────────────────────────────────────

  async getTopBranches(limit = 10) {
    const { startOfDay, endOfDay } = this.getTodayBounds();

    const allBranches = await this.db.select().from(branches);

    const records = await this.db
      .select()
      .from(attendanceRecords)
      .where(
        and(
          gte(attendanceRecords.checkInAt, startOfDay),
          lt(attendanceRecords.checkInAt, endOfDay),
        ),
      );

    const branchStats = allBranches.map((branch) => {
      const branchRecords = records.filter((r) => r.branchId === branch.id);
      const totalEmployees = branchRecords.length;
      const onTimeCount = branchRecords.filter(
        (r) => r.status === AttendanceStatus.ON_TIME || r.status === AttendanceStatus.EARLY_LEAVE,
      ).length;

      const onTimeRate = totalEmployees > 0 ? onTimeCount / totalEmployees : 0;

      return {
        branchId: branch.id,
        branchName: branch.name,
        onTimeRate,
        totalEmployees,
      };
    });

    // Sort by on-time rate descending, take top N
    return branchStats
      .sort((a, b) => b.onTimeRate - a.onTimeRate)
      .slice(0, limit);
  }

  // ─── Layout ───────────────────────────────────────────────────────────────────

  async saveLayout(userId: string, breakpoint: DashboardBreakpoint, layoutData: unknown) {
    const existing = await this.db
      .select()
      .from(dashboardLayouts)
      .where(
        and(
          eq(dashboardLayouts.userId, userId),
          eq(dashboardLayouts.breakpoint, breakpoint),
        ),
      )
      .limit(1);

    const now = new Date();

    if (existing.length > 0) {
      const updated = await this.db
        .update(dashboardLayouts)
        .set({ layoutData, updatedAt: now })
        .where(eq(dashboardLayouts.id, existing[0].id))
        .returning();
      return updated[0];
    }

    const id = crypto.randomUUID();
    const inserted = await this.db
      .insert(dashboardLayouts)
      .values({
        id,
        userId,
        breakpoint,
        layoutData,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return inserted[0];
  }

  async getLayout(userId: string, breakpoint: DashboardBreakpoint) {
    const found = await this.db
      .select()
      .from(dashboardLayouts)
      .where(
        and(
          eq(dashboardLayouts.userId, userId),
          eq(dashboardLayouts.breakpoint, breakpoint),
        ),
      )
      .limit(1);

    return found[0] ?? null;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private toLocalDateString(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private getTodayBounds() {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { startOfDay, endOfDay };
  }
}
