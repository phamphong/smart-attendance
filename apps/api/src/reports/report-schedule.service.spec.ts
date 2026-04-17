import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { ReportPeriodType, ReportFormat } from '@smart-attendance/shared';

// Mock the database providers module to avoid postgres connection on import
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db to avoid postgres client on import
vi.mock('@smart-attendance/db', () => ({
  reportSchedules: {
    id: 'id',
    name: 'name',
    periodType: 'periodType',
    cutoffConfig: 'cutoffConfig',
    cronExpression: 'cronExpression',
    format: 'format',
    recipients: 'recipients',
    branchId: 'branchId',
    isActive: 'isActive',
    createdBy: 'createdBy',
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

import { ReportScheduleService } from './report-schedule.service';

// ─── Mock Data Helpers ─────────────────────────────────────────────────────────

function makeSchedule(overrides: Partial<{
  id: string;
  name: string;
  periodType: ReportPeriodType;
  cutoffConfig: { day?: number | 'last'; day_of_week?: string; time: string };
  cronExpression: string;
  format: ReportFormat;
  recipients: string[];
  branchId: string | null;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}> = {}) {
  return {
    id: overrides.id ?? 'sched-1',
    name: overrides.name ?? 'Monthly Report',
    periodType: overrides.periodType ?? ReportPeriodType.MONTHLY,
    cutoffConfig: overrides.cutoffConfig ?? { day: 1, time: '08:00' },
    cronExpression: overrides.cronExpression ?? '0 8 1 * *',
    format: overrides.format ?? ReportFormat.XLSX,
    recipients: overrides.recipients ?? ['admin@example.com'],
    branchId: overrides.branchId ?? null,
    isActive: overrides.isActive ?? true,
    createdBy: overrides.createdBy ?? 'user-admin',
    createdAt: overrides.createdAt ?? new Date('2024-01-01T00:00:00'),
    updatedAt: overrides.updatedAt ?? new Date('2024-01-01T00:00:00'),
  };
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe('ReportScheduleService', () => {
  let service: ReportScheduleService;
  let mockDb: {
    select: ReturnType<typeof vi.fn>;
    insert: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    const chainMock = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
      returning: vi.fn().mockResolvedValue([]),
      values: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
    };

    mockDb = {
      select: vi.fn(() => ({ ...chainMock })),
      insert: vi.fn(() => ({ ...chainMock })),
      update: vi.fn(() => ({ ...chainMock })),
      delete: vi.fn(() => ({ ...chainMock })),
    };

    service = new ReportScheduleService(mockDb as any);
  });

  // ─── create ───────────────────────────────────────────────────────────────────

  describe('create', () => {
    it('should insert a schedule and return it', async () => {
      const schedule = makeSchedule();
      mockDb.insert.mockReturnValue({
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([schedule]),
      });

      const result = await service.create(
        {
          name: 'Monthly Report',
          periodType: ReportPeriodType.MONTHLY,
          cutoffConfig: { day: 1, time: '08:00' },
          format: ReportFormat.XLSX,
          recipients: ['admin@example.com'],
        },
        'user-admin',
      );

      expect(result).toEqual(schedule);
      expect(mockDb.insert).toHaveBeenCalledOnce();
    });

    it('should generate the correct cron expression', async () => {
      const schedule = makeSchedule({ cronExpression: '0 8 1 * *' });
      const insertValues = vi.fn().mockReturnThis();
      const insertReturning = vi.fn().mockResolvedValue([schedule]);
      mockDb.insert.mockReturnValue({
        values: insertValues,
        returning: insertReturning,
      });

      await service.create(
        {
          name: 'Monthly Report',
          periodType: ReportPeriodType.MONTHLY,
          cutoffConfig: { day: 1, time: '08:00' },
          format: ReportFormat.XLSX,
          recipients: ['admin@example.com'],
        },
        'user-admin',
      );

      const valuesArg = insertValues.mock.calls[0][0];
      expect(valuesArg.cronExpression).toBe('0 8 1 * *');
    });
  });

  // ─── findAll ──────────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('should return paginated schedules', async () => {
      const schedules = [makeSchedule({ id: 'sched-1' }), makeSchedule({ id: 'sched-2' })];

      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue(schedules),
      });

      const result = await service.findAll({ limit: 20 });

      expect(result.data).toHaveLength(2);
      expect(result.meta.hasMore).toBe(false);
    });

    it('should set hasMore=true when more records exist', async () => {
      const schedules = Array.from({ length: 3 }, (_, i) =>
        makeSchedule({ id: `sched-${i}`, createdAt: new Date(`2024-01-${String(i + 1).padStart(2, '0')}T00:00:00`) }),
      );

      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue(schedules),
      });

      const result = await service.findAll({ limit: 2 });

      expect(result.data).toHaveLength(2);
      expect(result.meta.hasMore).toBe(true);
    });
  });

  // ─── findById ─────────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('should return the schedule if found', async () => {
      const schedule = makeSchedule({ id: 'sched-abc' });

      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([schedule]),
      });

      const result = await service.findById('sched-abc');

      expect(result).toEqual(schedule);
    });

    it('should throw NotFoundException if not found', async () => {
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([]),
      });

      await expect(service.findById('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  // ─── update ───────────────────────────────────────────────────────────────────

  describe('update', () => {
    it('should update a schedule and return it', async () => {
      const existing = makeSchedule({ id: 'sched-1' });
      const updated = makeSchedule({ id: 'sched-1', name: 'Updated Report' });

      // findById call
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([existing]),
      });

      mockDb.update.mockReturnValue({
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([updated]),
      });

      const result = await service.update('sched-1', { name: 'Updated Report' });

      expect(result.name).toBe('Updated Report');
    });

    it('should throw NotFoundException when updating non-existent schedule', async () => {
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([]),
      });

      await expect(service.update('nonexistent', { name: 'New Name' })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ─── delete ───────────────────────────────────────────────────────────────────

  describe('delete', () => {
    it('should delete a schedule and return success', async () => {
      const existing = makeSchedule({ id: 'sched-1' });

      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([existing]),
      });

      mockDb.delete.mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      });

      const result = await service.delete('sched-1');

      expect(result).toEqual({ success: true });
      expect(mockDb.delete).toHaveBeenCalledOnce();
    });

    it('should throw NotFoundException when deleting non-existent schedule', async () => {
      mockDb.select.mockReturnValue({
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([]),
      });

      await expect(service.delete('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  // ─── generateCronExpression ───────────────────────────────────────────────────

  describe('generateCronExpression', () => {
    it('should generate correct weekly cron for monday at 09:00', () => {
      const cron = service.generateCronExpression(ReportPeriodType.WEEKLY, {
        day_of_week: 'monday',
        time: '09:00',
      });
      expect(cron).toBe('0 9 * * 1');
    });

    it('should generate correct weekly cron for friday at 17:30', () => {
      const cron = service.generateCronExpression(ReportPeriodType.WEEKLY, {
        day_of_week: 'friday',
        time: '17:30',
      });
      expect(cron).toBe('30 17 * * 5');
    });

    it('should generate correct monthly cron on day 15 at 08:00', () => {
      const cron = service.generateCronExpression(ReportPeriodType.MONTHLY, {
        day: 15,
        time: '08:00',
      });
      expect(cron).toBe('0 8 15 * *');
    });

    it('should generate last-day-of-month cron', () => {
      const cron = service.generateCronExpression(ReportPeriodType.MONTHLY, {
        day: 'last',
        time: '23:59',
      });
      expect(cron).toBe('59 23 L * *');
    });

    it('should generate quarterly cron (Jan, Apr, Jul, Oct)', () => {
      const cron = service.generateCronExpression(ReportPeriodType.QUARTERLY, {
        day: 1,
        time: '06:00',
      });
      expect(cron).toBe('0 6 1 1,4,7,10 *');
    });

    it('should generate yearly cron on Jan 1 at midnight', () => {
      const cron = service.generateCronExpression(ReportPeriodType.YEARLY, {
        day: 1,
        time: '00:00',
      });
      expect(cron).toBe('0 0 1 1 *');
    });

    it('should default to monday (1) for weekly when day_of_week is missing', () => {
      const cron = service.generateCronExpression(ReportPeriodType.WEEKLY, {
        time: '08:00',
      });
      expect(cron).toBe('0 8 * * 1');
    });

    it('should default to day 1 for monthly when day is missing', () => {
      const cron = service.generateCronExpression(ReportPeriodType.MONTHLY, {
        time: '10:00',
      });
      expect(cron).toBe('0 10 1 * *');
    });
  });
});
