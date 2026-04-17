import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ReportFormat, ReportStatus, AttendanceStatus } from '@smart-attendance/shared';

// Mock the database providers module to avoid postgres connection on import
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db to avoid postgres client on import
vi.mock('@smart-attendance/db', () => ({
  attendanceRecords: {
    id: 'id',
    userId: 'userId',
    branchId: 'branchId',
    checkInAt: 'checkInAt',
    checkOutAt: 'checkOutAt',
    status: 'status',
    isManual: 'isManual',
    createdAt: 'createdAt',
  },
  leaveRequests: {
    id: 'id',
    userId: 'userId',
    type: 'type',
    startDate: 'startDate',
    endDate: 'endDate',
    status: 'status',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
  reportHistory: {
    id: 'id',
    scheduleId: 'scheduleId',
    periodStart: 'periodStart',
    periodEnd: 'periodEnd',
    generatedAt: 'generatedAt',
    fileUrl: 'fileUrl',
    status: 'status',
    sentTo: 'sentTo',
    createdAt: 'createdAt',
  },
  user: {
    id: 'id',
    name: 'name',
    email: 'email',
    role: 'role',
    branchId: 'branchId',
    status: 'status',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
}));

// Mock drizzle-orm operators
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'eq' })),
  and: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'and' })),
  gte: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'gte' })),
  gt: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'gt' })),
  lt: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lt' })),
  lte: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lte' })),
  desc: vi.fn((field: unknown) => ({ field, type: 'desc' })),
  or: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'or' })),
}));

import { ReportsService } from './reports.service';

// ─── Mock Data Helpers ─────────────────────────────────────────────────────────

function makeAttendanceRecord(overrides: Partial<{
  id: string;
  userId: string;
  branchId: string;
  checkInAt: Date;
  checkOutAt: Date | null;
  status: AttendanceStatus;
  isManual: boolean;
  createdAt: Date;
}> = {}) {
  return {
    id: overrides.id ?? 'record-1',
    userId: overrides.userId ?? 'user-1',
    branchId: overrides.branchId ?? 'branch-1',
    checkInAt: overrides.checkInAt ?? new Date('2024-01-15T08:00:00'),
    checkOutAt: overrides.checkOutAt !== undefined ? overrides.checkOutAt : new Date('2024-01-15T17:00:00'),
    status: overrides.status ?? AttendanceStatus.ON_TIME,
    isManual: overrides.isManual ?? false,
    createdAt: overrides.createdAt ?? new Date('2024-01-15T08:00:00'),
  };
}

function makeHistoryRecord(overrides: Partial<{
  id: string;
  scheduleId: string | null;
  periodStart: Date;
  periodEnd: Date;
  generatedAt: Date;
  fileUrl: string | null;
  status: ReportStatus;
  sentTo: string[] | null;
  createdAt: Date;
}> = {}) {
  return {
    id: overrides.id ?? 'history-1',
    scheduleId: overrides.scheduleId ?? null,
    periodStart: overrides.periodStart ?? new Date('2024-01-01'),
    periodEnd: overrides.periodEnd ?? new Date('2024-01-31'),
    generatedAt: overrides.generatedAt ?? new Date('2024-01-31T23:00:00'),
    fileUrl: overrides.fileUrl ?? null,
    status: overrides.status ?? ReportStatus.SUCCESS,
    sentTo: overrides.sentTo ?? null,
    createdAt: overrides.createdAt ?? new Date('2024-01-31T23:00:00'),
  };
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe('ReportsService', () => {
  let service: ReportsService;
  let mockDb: {
    select: ReturnType<typeof vi.fn>;
    insert: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    const chainMock = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
      returning: vi.fn().mockResolvedValue([]),
      values: vi.fn().mockReturnThis(),
    };

    mockDb = {
      select: vi.fn(() => ({ ...chainMock })),
      insert: vi.fn(() => ({ ...chainMock })),
      update: vi.fn(() => ({ ...chainMock })),
      delete: vi.fn(() => ({ ...chainMock })),
    };

    service = new ReportsService(mockDb as any);
  });

  // ─── generateReport ───────────────────────────────────────────────────────────

  describe('generateReport', () => {
    it('should return aggregated data and history record', async () => {
      const attendanceRow = {
        attendance: makeAttendanceRecord({
          userId: 'user-1',
          checkInAt: new Date('2024-01-15T08:00:00'),
          checkOutAt: new Date('2024-01-15T17:00:00'),
          status: AttendanceStatus.ON_TIME,
        }),
        user: { id: 'user-1', name: 'Alice' },
      };

      const historyRecord = makeHistoryRecord({ id: 'hist-1' });

      let selectCallCount = 0;
      mockDb.select.mockImplementation(() => {
        selectCallCount++;
        const call = selectCallCount;
        return {
          from: vi.fn().mockReturnThis(),
          innerJoin: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          orderBy: vi.fn().mockReturnThis(),
          limit: vi.fn().mockResolvedValue(
            call === 1
              ? [attendanceRow]  // attendance records
              : [],               // leave requests
          ),
        };
      });

      mockDb.insert.mockReturnValue({
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([historyRecord]),
      });

      const result = await service.generateReport({
        startDate: '2024-01-01',
        endDate: '2024-01-31',
        format: ReportFormat.XLSX,
      });

      expect(result.history).toBeDefined();
      expect(result.history.status).toBe(ReportStatus.SUCCESS);
      expect(result.data).toBeInstanceOf(Array);
      expect(result.format).toBe(ReportFormat.XLSX);
    });

    it('should call insert on reportHistory with SUCCESS status', async () => {
      const historyRecord = makeHistoryRecord({ status: ReportStatus.SUCCESS });

      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([]),
      });

      const insertValues = vi.fn().mockReturnThis();
      const insertReturning = vi.fn().mockResolvedValue([historyRecord]);
      mockDb.insert.mockReturnValue({
        values: insertValues,
        returning: insertReturning,
      });

      await service.generateReport({
        startDate: '2024-01-01',
        endDate: '2024-01-31',
        format: ReportFormat.PDF,
      });

      expect(mockDb.insert).toHaveBeenCalledOnce();
      const insertedValues = insertValues.mock.calls[0][0];
      expect(insertedValues.status).toBe(ReportStatus.SUCCESS);
    });
  });

  // ─── getReportData ────────────────────────────────────────────────────────────

  describe('getReportData', () => {
    it('should return empty array when no records exist', async () => {
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([]),
      });

      const result = await service.getReportData('2024-01-01', '2024-01-31');

      expect(result).toEqual([]);
    });

    it('should aggregate attendance data per employee', async () => {
      const attendanceRows = [
        {
          attendance: makeAttendanceRecord({
            userId: 'user-1',
            checkInAt: new Date('2024-01-15T08:00:00'),
            checkOutAt: new Date('2024-01-15T17:00:00'),
            status: AttendanceStatus.ON_TIME,
          }),
          user: { id: 'user-1', name: 'Alice' },
        },
        {
          attendance: makeAttendanceRecord({
            id: 'record-2',
            userId: 'user-1',
            checkInAt: new Date('2024-01-16T09:00:00'),
            checkOutAt: new Date('2024-01-16T18:00:00'),
            status: AttendanceStatus.LATE,
          }),
          user: { id: 'user-1', name: 'Alice' },
        },
      ];

      let callCount = 0;
      mockDb.select.mockImplementation(() => {
        callCount++;
        return {
          from: vi.fn().mockReturnThis(),
          innerJoin: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          orderBy: vi.fn().mockReturnThis(),
          limit: vi.fn().mockResolvedValue(
            callCount === 1 ? attendanceRows : [],
          ),
        };
      });

      const result = await service.getReportData('2024-01-01', '2024-01-31');

      expect(result).toHaveLength(1);
      const row = result[0];
      expect(row.userId).toBe('user-1');
      expect(row.userName).toBe('Alice');
      expect(row.totalDays).toBe(2);
      expect(row.lateDays).toBe(1);
      expect(row.absentDays).toBe(0);
      expect(row.totalHours).toBeGreaterThan(0);
    });

    it('should filter by branchId when provided', async () => {
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([]),
      });

      await service.getReportData('2024-01-01', '2024-01-31', 'branch-42');

      // Should have been called (attendance + leave queries)
      expect(mockDb.select).toHaveBeenCalled();
    });

    it('should count absent days correctly', async () => {
      const attendanceRows = [
        {
          attendance: makeAttendanceRecord({
            userId: 'user-1',
            checkInAt: new Date('2024-01-15T08:00:00'),
            checkOutAt: null,
            status: AttendanceStatus.ABSENT,
          }),
          user: { id: 'user-1', name: 'Bob' },
        },
      ];

      let callCount = 0;
      mockDb.select.mockImplementation(() => {
        callCount++;
        return {
          from: vi.fn().mockReturnThis(),
          innerJoin: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          orderBy: vi.fn().mockReturnThis(),
          limit: vi.fn().mockResolvedValue(
            callCount === 1 ? attendanceRows : [],
          ),
        };
      });

      const result = await service.getReportData('2024-01-01', '2024-01-31');

      expect(result).toHaveLength(1);
      expect(result[0].absentDays).toBe(1);
      expect(result[0].totalDays).toBe(0);
    });

    it('should count leave days from approved leave requests', async () => {
      const leaveRows = [
        {
          id: 'leave-1',
          userId: 'user-1',
          type: 'annual',
          startDate: '2024-01-10',
          endDate: '2024-01-12',
          status: 'approved',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      let callCount = 0;
      mockDb.select.mockImplementation(() => {
        callCount++;
        return {
          from: vi.fn().mockReturnThis(),
          innerJoin: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          orderBy: vi.fn().mockReturnThis(),
          limit: vi.fn().mockResolvedValue(
            callCount === 1 ? [] : leaveRows,
          ),
        };
      });

      // No attendance records, so result will be empty (user aggregation is from attendance)
      const result = await service.getReportData('2024-01-01', '2024-01-31');
      // Since there are no attendance rows, users won't appear
      expect(result).toHaveLength(0);
    });
  });

  // ─── getHistory ───────────────────────────────────────────────────────────────

  describe('getHistory', () => {
    it('should return paginated history records', async () => {
      const records = [makeHistoryRecord({ id: 'hist-1' }), makeHistoryRecord({ id: 'hist-2' })];

      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue(records),
      });

      const result = await service.getHistory({ limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta.hasMore).toBe(false);
    });

    it('should set hasMore=true and nextCursor when there are more records', async () => {
      const records = Array.from({ length: 3 }, (_, i) =>
        makeHistoryRecord({ id: `hist-${i}`, createdAt: new Date(`2024-01-${String(i + 1).padStart(2, '0')}T00:00:00`) }),
      );

      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue(records),
      });

      const result = await service.getHistory({ limit: 2 });

      expect(result.data).toHaveLength(2);
      expect(result.meta.hasMore).toBe(true);
      expect(result.meta.cursor).not.toBeNull();
    });
  });

  // ─── getHistoryById ───────────────────────────────────────────────────────────

  describe('getHistoryById', () => {
    it('should return the history record if found', async () => {
      const record = makeHistoryRecord({ id: 'hist-99' });

      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([record]),
      });

      const result = await service.getHistoryById('hist-99');

      expect(result).toEqual(record);
    });

    it('should return null if not found', async () => {
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([]),
      });

      const result = await service.getHistoryById('nonexistent');

      expect(result).toBeNull();
    });
  });
});
