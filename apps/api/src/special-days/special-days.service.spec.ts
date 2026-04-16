import { describe, it, expect, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import {
  SpecialDayType,
  SpecialDayScope,
  StreakMode,
} from '@smart-attendance/shared';

// Mock the database providers module to avoid postgres connection on import
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db to avoid postgres client on import
vi.mock('@smart-attendance/db', () => ({
  specialDays: {
    id: 'id',
    type: 'type',
    scope: 'scope',
    branchId: 'branchId',
    date: 'date',
    title: 'title',
    description: 'description',
    streakMode: 'streakMode',
    customSchedule: 'customSchedule',
    customLocation: 'customLocation',
    createdBy: 'createdBy',
    createdAt: 'createdAt',
  },
}));

// Mock drizzle-orm operators
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'eq' })),
  and: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'and' })),
  or: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'or' })),
  gte: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'gte' })),
  lte: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lte' })),
}));

import { SpecialDaysService } from './special-days.service';

// ─── Mock Data Helpers ─────────────────────────────────────────────────────────

function makeHoliday(overrides: Partial<{
  id: string;
  type: SpecialDayType;
  scope: SpecialDayScope;
  branchId: string | null;
  date: string;
  title: string;
  description: string | null;
  streakMode: StreakMode | null;
  customSchedule: unknown;
  customLocation: unknown;
  createdBy: string;
  createdAt: Date;
}> = {}) {
  return {
    id: 'day-1',
    type: SpecialDayType.HOLIDAY,
    scope: SpecialDayScope.SYSTEM,
    branchId: null,
    date: '2025-01-01',
    title: 'New Year',
    description: null,
    streakMode: null,
    customSchedule: null,
    customLocation: null,
    createdBy: 'user-1',
    createdAt: new Date(),
    ...overrides,
  };
}

function makeBranchOff(overrides: Partial<{
  id: string;
  type: SpecialDayType;
  scope: SpecialDayScope;
  branchId: string | null;
  date: string;
  title: string;
  description: string | null;
  streakMode: StreakMode | null;
  customSchedule: unknown;
  customLocation: unknown;
  createdBy: string;
  createdAt: Date;
}> = {}) {
  return makeHoliday({
    id: 'day-2',
    type: SpecialDayType.BRANCH_OFF,
    scope: SpecialDayScope.BRANCH,
    branchId: 'branch-1',
    date: '2025-06-15',
    title: 'Branch Closure',
    ...overrides,
  });
}

function makeExtraWork(overrides: Partial<{
  id: string;
  type: SpecialDayType;
  scope: SpecialDayScope;
  branchId: string | null;
  date: string;
  title: string;
  description: string | null;
  streakMode: StreakMode | null;
  customSchedule: unknown;
  customLocation: unknown;
  createdBy: string;
  createdAt: Date;
}> = {}) {
  return makeHoliday({
    id: 'day-3',
    type: SpecialDayType.EXTRA_WORK,
    scope: SpecialDayScope.SYSTEM,
    streakMode: StreakMode.ALL_HANDS,
    date: '2025-03-10',
    title: 'All Hands Day',
    ...overrides,
  });
}

// ─── DB Mock Builder ───────────────────────────────────────────────────────────

type SpecialDayRecord = ReturnType<typeof makeHoliday>;

function buildDbMock(options: {
  existingDay?: SpecialDayRecord | null;
  insertReturns?: SpecialDayRecord;
  updateReturns?: SpecialDayRecord;
  selectManyReturns?: SpecialDayRecord[];
} = {}) {
  const {
    existingDay,
    insertReturns,
    updateReturns,
    selectManyReturns = [],
  } = options;

  // select chain: db.select().from().where().limit() → array
  // or db.select().from().where() → array (for findByDateRange / getSpecialDayForDate)
  const limitFn = vi.fn().mockResolvedValue(
    existingDay !== undefined ? (existingDay ? [existingDay] : []) : selectManyReturns,
  );

  // Thenable for direct await (findByDateRange uses no .limit())
  const whereFnForSelect = vi.fn().mockReturnValue({
    limit: limitFn,
    then: (resolve: (v: SpecialDayRecord[]) => unknown) =>
      Promise.resolve(selectManyReturns).then(resolve),
  });
  const fromFn = vi.fn().mockReturnValue({ where: whereFnForSelect });
  const selectFn = vi.fn().mockReturnValue({ from: fromFn });

  // update chain: db.update().set().where().returning()
  const updateReturningFn = vi.fn().mockResolvedValue(
    updateReturns ? [updateReturns] : [],
  );
  const updateWhereFn = vi.fn().mockReturnValue({ returning: updateReturningFn });
  const updateSetFn = vi.fn().mockReturnValue({ where: updateWhereFn });
  const updateFn = vi.fn().mockReturnValue({ set: updateSetFn });

  // insert chain: db.insert().values().returning()
  const insertReturningFn = vi.fn().mockResolvedValue(
    insertReturns ? [insertReturns] : [],
  );
  const insertValuesFn = vi.fn().mockReturnValue({ returning: insertReturningFn });
  const insertFn = vi.fn().mockReturnValue({ values: insertValuesFn });

  // delete chain: db.delete().where()
  const deleteWhereFn = vi.fn().mockResolvedValue(undefined);
  const deleteFn = vi.fn().mockReturnValue({ where: deleteWhereFn });

  return {
    select: selectFn,
    update: updateFn,
    insert: insertFn,
    delete: deleteFn,
    _mocks: {
      limitFn,
      whereFnForSelect,
      fromFn,
      selectFn,
      updateReturningFn,
      updateWhereFn,
      updateSetFn,
      updateFn,
      insertReturningFn,
      insertValuesFn,
      insertFn,
      deleteFn,
      deleteWhereFn,
    },
  };
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe('SpecialDaysService', () => {
  const createdBy = 'user-admin-1';

  // ─── create ──────────────────────────────────────────────────────────────────

  describe('create', () => {
    it('should create a system-scope holiday and return it', async () => {
      const holiday = makeHoliday({ id: 'day-new', title: 'New Year' });
      const db = buildDbMock({ insertReturns: holiday });

      const service = new SpecialDaysService(db as never);
      const result = await service.create(
        {
          type: SpecialDayType.HOLIDAY,
          scope: SpecialDayScope.SYSTEM,
          date: '2025-01-01',
          title: 'New Year',
        },
        createdBy,
      );

      expect(db.insert).toHaveBeenCalled();
      expect(result).toEqual(holiday);
    });

    it('should create a branch-scope branch_off day and return it', async () => {
      const branchOff = makeBranchOff({ id: 'day-branch' });
      const db = buildDbMock({ insertReturns: branchOff });

      const service = new SpecialDaysService(db as never);
      const result = await service.create(
        {
          type: SpecialDayType.BRANCH_OFF,
          scope: SpecialDayScope.BRANCH,
          branchId: 'branch-1',
          date: '2025-06-15',
          title: 'Branch Closure',
        },
        createdBy,
      );

      expect(db.insert).toHaveBeenCalled();
      expect(result).toEqual(branchOff);
    });

    it('should create an extra_work day with a streak mode and return it', async () => {
      const extraWork = makeExtraWork({ id: 'day-extra', streakMode: StreakMode.BONUS_ROUND });
      const db = buildDbMock({ insertReturns: extraWork });

      const service = new SpecialDaysService(db as never);
      const result = await service.create(
        {
          type: SpecialDayType.EXTRA_WORK,
          scope: SpecialDayScope.SYSTEM,
          date: '2025-03-10',
          title: 'Bonus Work Day',
          streakMode: StreakMode.BONUS_ROUND,
        },
        createdBy,
      );

      expect(db.insert).toHaveBeenCalled();
      expect(result).toEqual(extraWork);
      expect(result.streakMode).toBe(StreakMode.BONUS_ROUND);
    });
  });

  // ─── findByDateRange ─────────────────────────────────────────────────────────

  describe('findByDateRange', () => {
    it('should return system-scope days when no branchId provided', async () => {
      const holiday = makeHoliday({ date: '2025-01-01' });
      const db = buildDbMock({ selectManyReturns: [holiday] });

      const service = new SpecialDaysService(db as never);
      const results = await service.findByDateRange('2025-01-01', '2025-01-31');

      expect(db.select).toHaveBeenCalled();
      expect(Array.isArray(results)).toBe(true);
    });

    it('should return both system and branch-scope days when branchId provided', async () => {
      const holiday = makeHoliday({ date: '2025-01-01' });
      const branchOff = makeBranchOff({ date: '2025-01-15' });
      const db = buildDbMock({ selectManyReturns: [holiday, branchOff] });

      const service = new SpecialDaysService(db as never);
      const results = await service.findByDateRange('2025-01-01', '2025-01-31', 'branch-1');

      expect(db.select).toHaveBeenCalled();
      expect(Array.isArray(results)).toBe(true);
    });

    it('should return empty array when no special days in range', async () => {
      const db = buildDbMock({ selectManyReturns: [] });

      const service = new SpecialDaysService(db as never);
      const results = await service.findByDateRange('2025-07-01', '2025-07-31');

      expect(Array.isArray(results)).toBe(true);
    });
  });

  // ─── findById ────────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('should return a special day when found', async () => {
      const holiday = makeHoliday({ id: 'day-1' });
      const db = buildDbMock({ existingDay: holiday });

      const service = new SpecialDaysService(db as never);
      const result = await service.findById('day-1');

      expect(result).toEqual(holiday);
    });

    it('should throw NotFoundException when special day does not exist', async () => {
      const db = buildDbMock({ existingDay: null });

      const service = new SpecialDaysService(db as never);

      await expect(service.findById('non-existent')).rejects.toThrow(NotFoundException);
    });
  });

  // ─── update ──────────────────────────────────────────────────────────────────

  describe('update', () => {
    it('should update an existing special day and return the updated record', async () => {
      const existing = makeHoliday({ id: 'day-1' });
      const updated = makeHoliday({ id: 'day-1', title: 'Updated Holiday' });
      const db = buildDbMock({ existingDay: existing, updateReturns: updated });

      const service = new SpecialDaysService(db as never);
      const result = await service.update('day-1', { title: 'Updated Holiday' });

      expect(db.update).toHaveBeenCalled();
      expect(result).toEqual(updated);
    });

    it('should throw NotFoundException when updating a non-existent special day', async () => {
      const db = buildDbMock({ existingDay: null });

      const service = new SpecialDaysService(db as never);

      await expect(
        service.update('non-existent', { title: 'Test' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── delete ──────────────────────────────────────────────────────────────────

  describe('delete', () => {
    it('should delete a special day and return success', async () => {
      const existing = makeHoliday({ id: 'day-1' });
      const db = buildDbMock({ existingDay: existing });

      const service = new SpecialDaysService(db as never);
      const result = await service.delete('day-1');

      expect(db.delete).toHaveBeenCalled();
      expect(result).toEqual({ success: true });
    });

    it('should throw NotFoundException when deleting a non-existent special day', async () => {
      const db = buildDbMock({ existingDay: null });

      const service = new SpecialDaysService(db as never);

      await expect(service.delete('non-existent')).rejects.toThrow(NotFoundException);
    });
  });

  // ─── getSpecialDayForDate ─────────────────────────────────────────────────────

  describe('getSpecialDayForDate', () => {
    it('should return a system-level special day for the given date', async () => {
      const holiday = makeHoliday({ date: '2025-01-01', scope: SpecialDayScope.SYSTEM });

      // Override select to simulate returning the system holiday
      const db = buildDbMock({});
      const limitFn = vi.fn().mockResolvedValue([holiday]);
      const whereFn = vi.fn().mockReturnValue({ limit: limitFn });
      const fromFn = vi.fn().mockReturnValue({ where: whereFn });
      db.select = vi.fn().mockReturnValue({ from: fromFn });

      const service = new SpecialDaysService(db as never);
      const result = await service.getSpecialDayForDate('2025-01-01', 'branch-1');

      expect(result).toEqual(holiday);
    });

    it('should return a branch-level special day for the given date', async () => {
      const branchOff = makeBranchOff({ date: '2025-06-15', branchId: 'branch-1' });

      const db = buildDbMock({});
      const limitFn = vi.fn().mockResolvedValue([branchOff]);
      const whereFn = vi.fn().mockReturnValue({ limit: limitFn });
      const fromFn = vi.fn().mockReturnValue({ where: whereFn });
      db.select = vi.fn().mockReturnValue({ from: fromFn });

      const service = new SpecialDaysService(db as never);
      const result = await service.getSpecialDayForDate('2025-06-15', 'branch-1');

      expect(result).toEqual(branchOff);
      expect(result?.branchId).toBe('branch-1');
    });

    it('should return null when no special day matches the date and branch', async () => {
      const db = buildDbMock({});
      const limitFn = vi.fn().mockResolvedValue([]);
      const whereFn = vi.fn().mockReturnValue({ limit: limitFn });
      const fromFn = vi.fn().mockReturnValue({ where: whereFn });
      db.select = vi.fn().mockReturnValue({ from: fromFn });

      const service = new SpecialDaysService(db as never);
      const result = await service.getSpecialDayForDate('2025-12-25', 'branch-99');

      expect(result).toBeNull();
    });
  });
});
