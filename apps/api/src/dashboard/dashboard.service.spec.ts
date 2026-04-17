import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AttendanceStatus, DashboardBreakpoint } from '@smart-attendance/shared';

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
  branches: {
    id: 'id',
    name: 'name',
    address: 'address',
    latitude: 'latitude',
    longitude: 'longitude',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
  dashboardLayouts: {
    id: 'id',
    userId: 'userId',
    layoutData: 'layoutData',
    breakpoint: 'breakpoint',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
  leaveRequests: {
    id: 'id',
    userId: 'userId',
    status: 'status',
    startDate: 'startDate',
    endDate: 'endDate',
  },
  user: {
    id: 'id',
    branchId: 'branchId',
    status: 'status',
  },
}));

// Mock drizzle-orm operators
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'eq' })),
  and: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'and' })),
  gte: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'gte' })),
  lt: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lt' })),
  lte: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lte' })),
  sql: Object.assign(vi.fn(), { raw: vi.fn() }),
}));

import { DashboardService } from './dashboard.service';

// ─── Mock Data Helpers ─────────────────────────────────────────────────────────

function makeAttendanceRecord(overrides: Partial<{
  id: string;
  userId: string;
  branchId: string;
  checkInAt: Date;
  checkOutAt: Date | null;
  status: AttendanceStatus;
  isManual: boolean;
}> = {}) {
  return {
    id: 'att-1',
    userId: 'user-1',
    branchId: 'branch-1',
    checkInAt: new Date(),
    checkOutAt: null,
    status: AttendanceStatus.ON_TIME,
    isManual: false,
    createdAt: new Date(),
    ...overrides,
  };
}

function makeBranch(overrides: Partial<{ id: string; name: string }> = {}) {
  return {
    id: 'branch-1',
    name: 'HQ Branch',
    address: '123 Main St',
    latitude: 10.0,
    longitude: 106.0,
    geofenceRadius: 100,
    locationMethod: 'wifi_only',
    workSchedule: {},
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeDashboardLayout(overrides: Partial<{
  id: string;
  userId: string;
  breakpoint: string;
  layoutData: unknown;
}> = {}) {
  return {
    id: 'layout-1',
    userId: 'user-1',
    breakpoint: DashboardBreakpoint.LG,
    layoutData: [{ i: 'widget-1', x: 0, y: 0, w: 6, h: 4 }],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

// ─── DB Mock Builder ──────────────────────────────────────────────────────────

function buildDbMock(options: {
  attendanceRows?: ReturnType<typeof makeAttendanceRecord>[];
  branchRows?: ReturnType<typeof makeBranch>[];
  layoutRows?: ReturnType<typeof makeDashboardLayout>[];
  insertReturns?: unknown;
  updateReturns?: unknown;
} = {}) {
  const {
    attendanceRows = [],
    branchRows = [],
    layoutRows = [],
    insertReturns,
    updateReturns,
  } = options;

  // Track which table is being selected from to return proper data
  let selectCallCount = 0;
  const tableDataMap = [attendanceRows, branchRows, layoutRows];

  const buildSelectChain = (rows: unknown[]) => {
    const limitFn = vi.fn().mockResolvedValue(rows);
    const whereFn = vi.fn().mockReturnValue({ limit: limitFn, where: vi.fn().mockReturnValue({ limit: limitFn }) });
    const fromFn = vi.fn().mockReturnValue({ where: whereFn, limit: limitFn });
    return { from: fromFn };
  };

  const selectFn = vi.fn().mockImplementation(() => {
    const idx = selectCallCount % tableDataMap.length;
    selectCallCount++;
    return buildSelectChain(tableDataMap[idx]);
  });

  const insertReturningFn = vi.fn().mockResolvedValue(insertReturns ? [insertReturns] : []);
  const insertValuesFn = vi.fn().mockReturnValue({ returning: insertReturningFn });
  const insertFn = vi.fn().mockReturnValue({ values: insertValuesFn });

  const updateReturningFn = vi.fn().mockResolvedValue(updateReturns ? [updateReturns] : []);
  const updateWhereFn = vi.fn().mockReturnValue({ returning: updateReturningFn });
  const updateSetFn = vi.fn().mockReturnValue({ where: updateWhereFn });
  const updateFn = vi.fn().mockReturnValue({ set: updateSetFn });

  return {
    select: selectFn,
    insert: insertFn,
    update: updateFn,
    delete: vi.fn(),
    _getSelectCallCount: () => selectCallCount,
  };
}

// More explicit DB mock for complex test scenarios
// Each call to db.select().from() returns data from the next entry in selectResults.
// Supports:
//   await db.select().from(table)               → rows (via thenable from())
//   await db.select().from(table).where(cond)   → rows (via thenable where())
//   await db.select().from(table).where(cond).limit(n)  → rows (via thenable limit())
function buildExplicitDbMock(selectResults: unknown[][]) {
  let callIdx = 0;

  const selectFn = vi.fn().mockImplementation(() => {
    const rows = selectResults[callIdx] ?? [];
    callIdx++;

    // Make a thenable that also supports chaining (where, limit, innerJoin)
    const makeThenable = (data: unknown[]) => {
      const p = Promise.resolve(data);
      const limitFn = vi.fn().mockImplementation(() => makeThenable(data));
      const whereFn = vi.fn().mockImplementation(() => makeThenable(data));
      const innerJoinFn = vi.fn().mockImplementation(() => makeThenable(data));
      const leftJoinFn = vi.fn().mockImplementation(() => makeThenable(data));
      return Object.assign(p, {
        where: whereFn,
        limit: limitFn,
        innerJoin: innerJoinFn,
        leftJoin: leftJoinFn,
      });
    };

    const fromFn = vi.fn().mockImplementation(() => makeThenable(rows));
    return { from: fromFn };
  });

  const insertReturningFn = vi.fn().mockResolvedValue([]);
  const insertValuesFn = vi.fn().mockReturnValue({ returning: insertReturningFn });
  const insertFn = vi.fn().mockReturnValue({ values: insertValuesFn });

  const updateReturningFn = vi.fn().mockResolvedValue([]);
  const updateWhereFn = vi.fn().mockReturnValue({ returning: updateReturningFn });
  const updateSetFn = vi.fn().mockReturnValue({ where: updateWhereFn });
  const updateFn = vi.fn().mockReturnValue({ set: updateSetFn });

  return {
    select: selectFn,
    insert: insertFn,
    update: updateFn,
    delete: vi.fn(),
  };
}

function buildService(db: ReturnType<typeof buildDbMock>) {
  return new DashboardService(db as never);
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe('DashboardService', () => {

  // ─── getTodaySummary ──────────────────────────────────────────────────────────

  describe('getTodaySummary', () => {
    it('should return correct counts for today with mixed statuses', async () => {
      const records = [
        makeAttendanceRecord({ id: 'att-1', status: AttendanceStatus.ON_TIME }),
        makeAttendanceRecord({ id: 'att-2', status: AttendanceStatus.ON_TIME }),
        makeAttendanceRecord({ id: 'att-3', status: AttendanceStatus.LATE }),
        makeAttendanceRecord({ id: 'att-4', status: AttendanceStatus.ABSENT }),
        makeAttendanceRecord({ id: 'att-5', status: AttendanceStatus.EARLY_LEAVE }),
      ];

      // 3 parallel queries: attendance, approvedLeavesToday, userCountRows
      const db = buildExplicitDbMock([
        records,
        [], // no approved leaves today
        [{ count: 10 }], // 10 active users in total
      ]);
      const service = buildService(db as never);

      const result = await service.getTodaySummary();

      // present = on_time + early_leave (3)
      expect(result.present).toBe(3);
      expect(result.late).toBe(1);
      expect(result.absent).toBe(1);
      expect(result.onLeave).toBe(0);
      expect(result.totalEmployees).toBe(10);
      // onTimeRate = present / (present + late) * 100 = 3 / 4 * 100 = 75
      expect(result.onTimeRate).toBe(75);
    });

    it('should return zeros when no records exist', async () => {
      const db = buildExplicitDbMock([[], [], [{ count: 0 }]]);
      const service = buildService(db as never);

      const result = await service.getTodaySummary();

      expect(result.totalEmployees).toBe(0);
      expect(result.present).toBe(0);
      expect(result.late).toBe(0);
      expect(result.absent).toBe(0);
      expect(result.onLeave).toBe(0);
      expect(result.onTimeRate).toBe(0);
    });

    it('should filter by branchId when provided', async () => {
      const records = [
        makeAttendanceRecord({ id: 'att-1', branchId: 'branch-1', status: AttendanceStatus.ON_TIME }),
      ];

      const db = buildExplicitDbMock([records, [], [{ count: 1 }]]);
      const service = buildService(db as never);

      const result = await service.getTodaySummary('branch-1');

      expect(result.totalEmployees).toBe(1);
      expect(result.present).toBe(1);
    });

    it('should count on-leave users via approved leaves', async () => {
      const records = [
        makeAttendanceRecord({ id: 'att-1', status: AttendanceStatus.ON_TIME }),
      ];
      // 2 users on approved leave today
      const leaves = [
        { userId: 'u-1', branchId: 'branch-1' },
        { userId: 'u-2', branchId: 'branch-1' },
      ];
      const db = buildExplicitDbMock([records, leaves, [{ count: 5 }]]);
      const service = buildService(db as never);

      const result = await service.getTodaySummary();

      expect(result.onLeave).toBe(2);
    });
  });

  // ─── getTrend ─────────────────────────────────────────────────────────────────

  describe('getTrend', () => {
    it('should return array of length 7 for week period', async () => {
      const db = buildExplicitDbMock([[]]);
      const service = buildService(db as never);

      const result = await service.getTrend(undefined, 'week');

      expect(result).toHaveLength(7);
      for (const point of result) {
        expect(point).toHaveProperty('date');
        expect(point).toHaveProperty('present');
        expect(point).toHaveProperty('late');
        expect(point).toHaveProperty('absent');
        expect(point).toHaveProperty('total');
      }
    });

    it('should return array of length 30 for month period', async () => {
      const db = buildExplicitDbMock([[]]);
      const service = buildService(db as never);

      const result = await service.getTrend(undefined, 'month');

      expect(result).toHaveLength(30);
    });

    it('should correctly count statuses per day', async () => {
      const today = new Date();
      const year = today.getFullYear();
      const month = String(today.getMonth() + 1).padStart(2, '0');
      const day = String(today.getDate()).padStart(2, '0');
      const todayStr = `${year}-${month}-${day}`;

      const records = [
        makeAttendanceRecord({ id: 'att-1', checkInAt: today, status: AttendanceStatus.ON_TIME }),
        makeAttendanceRecord({ id: 'att-2', checkInAt: today, status: AttendanceStatus.LATE }),
        makeAttendanceRecord({ id: 'att-3', checkInAt: today, status: AttendanceStatus.ABSENT }),
      ];

      const db = buildExplicitDbMock([records]);
      const service = buildService(db as never);

      const result = await service.getTrend(undefined, 'week');

      const todayPoint = result.find((p) => p.date === todayStr);
      expect(todayPoint).toBeDefined();
      expect(todayPoint!.present).toBe(1);
      expect(todayPoint!.late).toBe(1);
      expect(todayPoint!.absent).toBe(1);
      expect(todayPoint!.total).toBe(3);
    });

    it('should default to week period when period is not specified', async () => {
      const db = buildExplicitDbMock([[]]);
      const service = buildService(db as never);

      const result = await service.getTrend();

      expect(result).toHaveLength(7);
    });
  });

  // ─── getBranchComparison ──────────────────────────────────────────────────────

  describe('getBranchComparison', () => {
    it('should return data for all branches', async () => {
      const branchList = [
        makeBranch({ id: 'branch-1', name: 'HQ Branch' }),
        makeBranch({ id: 'branch-2', name: 'Branch 2' }),
        makeBranch({ id: 'branch-3', name: 'Branch 3' }),
      ];

      const records = [
        makeAttendanceRecord({ id: 'att-1', branchId: 'branch-1', status: AttendanceStatus.ON_TIME }),
        makeAttendanceRecord({ id: 'att-2', branchId: 'branch-2', status: AttendanceStatus.LATE }),
      ];

      const db = buildExplicitDbMock([branchList, records]);
      const service = buildService(db as never);

      const result = await service.getBranchComparison();

      expect(result).toHaveLength(3);
      expect(result.map(r => r.branchId)).toContain('branch-1');
      expect(result.map(r => r.branchId)).toContain('branch-2');
      expect(result.map(r => r.branchId)).toContain('branch-3');
    });

    it('should correctly aggregate statuses per branch', async () => {
      const branchList = [makeBranch({ id: 'branch-1', name: 'HQ Branch' })];

      const records = [
        makeAttendanceRecord({ id: 'att-1', branchId: 'branch-1', status: AttendanceStatus.ON_TIME }),
        makeAttendanceRecord({ id: 'att-2', branchId: 'branch-1', status: AttendanceStatus.LATE }),
        makeAttendanceRecord({ id: 'att-3', branchId: 'branch-1', status: AttendanceStatus.ABSENT }),
      ];

      const db = buildExplicitDbMock([branchList, records]);
      const service = buildService(db as never);

      const result = await service.getBranchComparison();

      expect(result).toHaveLength(1);
      expect(result[0].branchId).toBe('branch-1');
      expect(result[0].branchName).toBe('HQ Branch');
      expect(result[0].present).toBe(1);
      expect(result[0].late).toBe(1);
      expect(result[0].absent).toBe(1);
      expect(result[0].total).toBe(3);
      // onTimeRate = present / total * 100 = 1/3 * 100 ≈ 33.33
      expect(result[0].onTimeRate).toBeCloseTo(33.33, 1);
    });

    it('should return empty array when no branches exist', async () => {
      const db = buildExplicitDbMock([[], []]);
      const service = buildService(db as never);

      const result = await service.getBranchComparison();

      expect(result).toHaveLength(0);
    });
  });

  // ─── getTopBranches ───────────────────────────────────────────────────────────

  describe('getTopBranches', () => {
    it('should return branches sorted by on-time rate descending', async () => {
      const branchList = [
        makeBranch({ id: 'branch-1', name: 'Branch 1' }),
        makeBranch({ id: 'branch-2', name: 'Branch 2' }),
      ];

      // Branch 2 has 100% on-time, branch 1 has 50%
      const records = [
        makeAttendanceRecord({ id: 'att-1', branchId: 'branch-1', status: AttendanceStatus.ON_TIME }),
        makeAttendanceRecord({ id: 'att-2', branchId: 'branch-1', status: AttendanceStatus.LATE }),
        makeAttendanceRecord({ id: 'att-3', branchId: 'branch-2', status: AttendanceStatus.ON_TIME }),
        makeAttendanceRecord({ id: 'att-4', branchId: 'branch-2', status: AttendanceStatus.ON_TIME }),
      ];

      const db = buildExplicitDbMock([branchList, records]);
      const service = buildService(db as never);

      const result = await service.getTopBranches(10);

      expect(result[0].branchId).toBe('branch-2'); // Higher on-time rate
      expect(result[0].rank).toBe(1);
      expect(result[0].onTimeRate).toBe(100); // 0-100 scale
      expect(result[1].branchId).toBe('branch-1');
      expect(result[1].rank).toBe(2);
      expect(result[1].onTimeRate).toBe(50);
    });

    it('should respect the limit parameter', async () => {
      const branchList = [
        makeBranch({ id: 'branch-1', name: 'Branch 1' }),
        makeBranch({ id: 'branch-2', name: 'Branch 2' }),
        makeBranch({ id: 'branch-3', name: 'Branch 3' }),
      ];

      const db = buildExplicitDbMock([branchList, []]);
      const service = buildService(db as never);

      const result = await service.getTopBranches(2);

      expect(result).toHaveLength(2);
    });

    it('should handle branches with no attendance records (0% rate)', async () => {
      const branchList = [makeBranch({ id: 'branch-1', name: 'Empty Branch' })];

      const db = buildExplicitDbMock([branchList, []]);
      const service = buildService(db as never);

      const result = await service.getTopBranches(10);

      expect(result).toHaveLength(1);
      expect(result[0].onTimeRate).toBe(0);
      expect(result[0].totalEmployees).toBe(0);
    });
  });

  // ─── saveLayout and getLayout ─────────────────────────────────────────────────

  describe('saveLayout', () => {
    const sampleLayoutData = [{ i: 'widget-a', x: 0, y: 0, w: 6, h: 4 }];

    it('should insert new layout when none exists', async () => {
      const newLayout = makeDashboardLayout({ userId: 'user-1', layoutData: sampleLayoutData });

      const db = buildExplicitDbMock([[]]); // no existing layout
      (db.insert as ReturnType<typeof vi.fn>).mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([newLayout]),
        }),
      });

      const service = buildService(db as never);

      const result = await service.saveLayout('user-1', DashboardBreakpoint.LG, sampleLayoutData);

      expect(db.insert).toHaveBeenCalled();
      expect(result).toEqual(newLayout);
    });

    it('should update existing layout when one already exists', async () => {
      const existingLayout = makeDashboardLayout({ id: 'layout-1', userId: 'user-1' });
      const updatedLayout = makeDashboardLayout({ id: 'layout-1', userId: 'user-1', layoutData: sampleLayoutData });

      const db = buildExplicitDbMock([[existingLayout]]);
      (db.update as ReturnType<typeof vi.fn>).mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updatedLayout]),
          }),
        }),
      });

      const service = buildService(db as never);

      const result = await service.saveLayout('user-1', DashboardBreakpoint.LG, sampleLayoutData);

      expect(db.update).toHaveBeenCalled();
      expect(result).toEqual(updatedLayout);
    });
  });

  describe('getLayout', () => {
    it('should return saved layout when it exists', async () => {
      const savedLayout = makeDashboardLayout({
        userId: 'user-1',
        breakpoint: DashboardBreakpoint.LG,
        layoutData: [{ i: 'widget-1', x: 0, y: 0, w: 6, h: 4 }],
      });

      const db = buildExplicitDbMock([[savedLayout]]);
      const service = buildService(db as never);

      const result = await service.getLayout('user-1', DashboardBreakpoint.LG);

      expect(result).toEqual(savedLayout);
    });

    it('should return null when no layout exists', async () => {
      const db = buildExplicitDbMock([[]]);
      const service = buildService(db as never);

      const result = await service.getLayout('user-1', DashboardBreakpoint.LG);

      expect(result).toBeNull();
    });

    it('should round-trip: save then get returns same data', async () => {
      const layoutData = [{ i: 'summary', x: 0, y: 0, w: 12, h: 3 }];
      const savedLayout = makeDashboardLayout({ userId: 'user-1', layoutData });

      // For saveLayout: first select returns [] (no existing), then insert
      const db = buildExplicitDbMock([[], [savedLayout]]);
      (db.insert as ReturnType<typeof vi.fn>).mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([savedLayout]),
        }),
      });

      const service = buildService(db as never);

      const saved = await service.saveLayout('user-1', DashboardBreakpoint.LG, layoutData);
      expect(saved).toEqual(savedLayout);

      // Manually build a fresh mock for get
      const getDb = buildExplicitDbMock([[savedLayout]]);
      const getService = buildService(getDb as never);
      const retrieved = await getService.getLayout('user-1', DashboardBreakpoint.LG);
      expect(retrieved).toEqual(savedLayout);
    });
  });
});
