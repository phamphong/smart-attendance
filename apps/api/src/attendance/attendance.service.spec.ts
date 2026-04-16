import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException, ConflictException, NotFoundException } from '@nestjs/common';
import { AttendanceStatus, CheckMethod } from '@smart-attendance/shared';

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
    checkInMethod: 'checkInMethod',
    checkOutMethod: 'checkOutMethod',
    status: 'status',
    isManual: 'isManual',
    manualReason: 'manualReason',
    deviceFingerprint: 'deviceFingerprint',
    wifiSsid: 'wifiSsid',
    latitude: 'latitude',
    longitude: 'longitude',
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
  specialDays: {
    id: 'id',
    type: 'type',
    scope: 'scope',
    branchId: 'branchId',
    date: 'date',
    title: 'title',
    createdAt: 'createdAt',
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
  isNull: vi.fn((field: unknown) => ({ field, type: 'isNull' })),
  desc: vi.fn((field: unknown) => ({ field, type: 'desc' })),
  or: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'or' })),
}));

import { AttendanceService } from './attendance.service';

// ─── Mock Data Helpers ─────────────────────────────────────────────────────────

const defaultWorkSchedule = {
  monday: { check_in: '08:00', check_out: '17:00' },
  tuesday: { check_in: '08:00', check_out: '17:00' },
  wednesday: { check_in: '08:00', check_out: '17:00' },
  thursday: { check_in: '08:00', check_out: '17:00' },
  friday: { check_in: '08:00', check_out: '17:00' },
  saturday: null,
  sunday: null,
};

function makeBranch(overrides: Partial<{
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  geofenceRadius: number;
  workSchedule: typeof defaultWorkSchedule;
}> = {}) {
  return {
    id: 'branch-1',
    name: 'HQ Branch',
    address: '123 Main St',
    latitude: 10.0,
    longitude: 106.0,
    geofenceRadius: 100,
    locationMethod: 'wifi_only',
    workSchedule: defaultWorkSchedule,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeDevice(fingerprint = 'fp-abc123') {
  return {
    id: 'device-1',
    userId: 'user-1',
    deviceFingerprint: fingerprint,
    deviceName: 'My Phone',
    platform: 'ios',
    isActive: true,
    boundAt: new Date(),
    lastChangeAt: new Date(),
  };
}

function makeWifiConfig(ssid = 'OfficeWifi') {
  return {
    id: 'wifi-1',
    branchId: 'branch-1',
    ssid,
    bssid: 'AA:BB:CC:DD:EE:FF',
    createdAt: new Date(),
  };
}

function makeAttendanceRecord(overrides: Partial<{
  id: string;
  userId: string;
  branchId: string;
  checkInAt: Date;
  checkOutAt: Date | null;
  checkInMethod: CheckMethod;
  status: AttendanceStatus;
  isManual: boolean;
}> = {}) {
  return {
    id: 'att-1',
    userId: 'user-1',
    branchId: 'branch-1',
    checkInAt: new Date(),
    checkOutAt: null,
    checkInMethod: CheckMethod.WIFI,
    checkOutMethod: null,
    status: AttendanceStatus.ON_TIME,
    isManual: false,
    manualReason: null,
    deviceFingerprint: 'fp-abc123',
    wifiSsid: 'OfficeWifi',
    latitude: null,
    longitude: null,
    createdAt: new Date(),
    ...overrides,
  };
}

// ─── DB Mock Builder ───────────────────────────────────────────────────────────

function buildDbMock(options: {
  existingRecords?: ReturnType<typeof makeAttendanceRecord>[];
  insertReturns?: ReturnType<typeof makeAttendanceRecord>;
  updateReturns?: ReturnType<typeof makeAttendanceRecord>;
  selectResolvers?: ((table: unknown) => unknown[] | null)[];
} = {}) {
  const { existingRecords = [], insertReturns, updateReturns } = options;

  // Support for chained select calls with per-call resolvers
  let selectCallCount = 0;
  const resolvers = options.selectResolvers ?? [];

  const buildSelectChain = (defaultRecords: unknown[]) => {
    const orderByFn = vi.fn();
    const limitFn = vi.fn();
    const whereFn = vi.fn();
    const fromFn = vi.fn();

    // Wire up the chain: from → where → orderBy → limit
    limitFn.mockImplementation(() => {
      const idx = selectCallCount - 1;
      if (resolvers[idx] !== undefined) {
        return Promise.resolve(resolvers[idx](null) ?? []);
      }
      return Promise.resolve(defaultRecords);
    });
    orderByFn.mockReturnValue({ limit: limitFn, where: whereFn });
    whereFn.mockReturnValue({ limit: limitFn, orderBy: orderByFn });
    fromFn.mockReturnValue({ where: whereFn, orderBy: orderByFn, limit: limitFn });

    return { from: fromFn };
  };

  const selectFn = vi.fn().mockImplementation(() => {
    selectCallCount++;
    return buildSelectChain(existingRecords);
  });

  const insertReturningFn = vi.fn().mockResolvedValue(insertReturns ? [insertReturns] : []);
  const insertValuesFn = vi.fn().mockReturnValue({ returning: insertReturningFn });
  const insertFn = vi.fn().mockReturnValue({ values: insertValuesFn });

  const updateReturningFn = vi.fn().mockResolvedValue(updateReturns ? [updateReturns] : []);
  const updateWhereFn = vi.fn().mockReturnValue({ returning: updateReturningFn });
  const updateSetFn = vi.fn().mockReturnValue({ where: updateWhereFn });
  const updateFn = vi.fn().mockReturnValue({ set: updateSetFn });

  const deleteFn = vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) });

  return {
    select: selectFn,
    insert: insertFn,
    update: updateFn,
    delete: deleteFn,
    _selectCallCount: () => selectCallCount,
  };
}

// ─── Service Factory ──────────────────────────────────────────────────────────

function buildService(options: {
  db?: ReturnType<typeof buildDbMock>;
  device?: ReturnType<typeof makeDevice> | null;
  branch?: ReturnType<typeof makeBranch> | null;
  wifiConfigs?: ReturnType<typeof makeWifiConfig>[];
  existingRecords?: ReturnType<typeof makeAttendanceRecord>[];
  insertReturns?: ReturnType<typeof makeAttendanceRecord>;
  updateReturns?: ReturnType<typeof makeAttendanceRecord>;
} = {}) {
  const db = options.db ?? buildDbMock({
    existingRecords: options.existingRecords ?? [],
    insertReturns: options.insertReturns,
    updateReturns: options.updateReturns,
  });

  const branchesService = {
    findById: vi.fn().mockImplementation(() => {
      if (options.branch === null) {
        throw new NotFoundException('Branch not found');
      }
      return Promise.resolve(options.branch ?? makeBranch());
    }),
    getWifiConfigs: vi.fn().mockResolvedValue(options.wifiConfigs ?? [makeWifiConfig()]),
  };

  const devicesService = {
    getActiveDevice: vi.fn().mockResolvedValue(options.device !== undefined ? options.device : makeDevice()),
  };

  const service = new AttendanceService(db as never, branchesService as never, devicesService as never);

  return { service, db, branchesService, devicesService };
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe('AttendanceService', () => {

  // ─── checkIn ─────────────────────────────────────────────────────────────────

  describe('checkIn', () => {
    const baseCheckInInput = {
      branchId: 'branch-1',
      method: CheckMethod.WIFI,
      deviceFingerprint: 'fp-abc123',
      wifiSsid: 'OfficeWifi',
    };

    it('should check in successfully and return ON_TIME status when before scheduled time', async () => {
      // Make check-in happen at 07:30, schedule is 08:00 → on_time
      const newRecord = makeAttendanceRecord({ status: AttendanceStatus.ON_TIME });
      const { service } = buildService({ insertReturns: newRecord });

      // Mock date to 07:30
      const mockDate = new Date();
      mockDate.setHours(7, 30, 0, 0);
      vi.setSystemTime(mockDate);

      const result = await service.checkIn('user-1', baseCheckInInput);

      expect(result.status).toBe(AttendanceStatus.ON_TIME);

      vi.useRealTimers();
    });

    it('should check in successfully and return LATE status when after scheduled time', async () => {
      const newRecord = makeAttendanceRecord({ status: AttendanceStatus.LATE });
      const { service } = buildService({ insertReturns: newRecord });

      // Mock date to 09:00 (after 08:00 check-in time)
      const mockDate = new Date();
      mockDate.setHours(9, 0, 0, 0);
      vi.setSystemTime(mockDate);

      const result = await service.checkIn('user-1', baseCheckInInput);

      expect(result.status).toBe(AttendanceStatus.LATE);

      vi.useRealTimers();
    });

    it('should throw 403 when device fingerprint does not match', async () => {
      const { service } = buildService({ device: makeDevice('fp-different') });

      await expect(
        service.checkIn('user-1', { ...baseCheckInInput, deviceFingerprint: 'fp-abc123' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw 403 when no active device exists', async () => {
      const { service } = buildService({ device: null });

      await expect(
        service.checkIn('user-1', baseCheckInInput),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw 409 when already checked in today', async () => {
      const existingRecord = makeAttendanceRecord();
      const { service } = buildService({ existingRecords: [existingRecord] });

      await expect(
        service.checkIn('user-1', baseCheckInInput),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw 403 when WiFi SSID does not match branch configs', async () => {
      const { service } = buildService({
        wifiConfigs: [makeWifiConfig('DifferentWifi')],
      });

      await expect(
        service.checkIn('user-1', { ...baseCheckInInput, wifiSsid: 'OfficeWifi' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── checkOut ────────────────────────────────────────────────────────────────

  describe('checkOut', () => {
    const baseCheckOutInput = {
      method: CheckMethod.WIFI,
      deviceFingerprint: 'fp-abc123',
      wifiSsid: 'OfficeWifi',
    };

    it('should check out successfully and return ON_TIME when on time', async () => {
      // Check-in at 07:30, check-out at 17:30, schedule 08:00-17:00 → on_time
      const checkInAt = new Date();
      checkInAt.setHours(7, 30, 0, 0);
      const existingRecord = makeAttendanceRecord({ checkInAt, status: AttendanceStatus.ON_TIME });
      const updatedRecord = makeAttendanceRecord({
        checkInAt,
        checkOutAt: new Date(),
        status: AttendanceStatus.ON_TIME,
      });

      const db = buildDbMock({
        existingRecords: [existingRecord],
        updateReturns: updatedRecord,
      });

      const { service } = buildService({ db });

      // Mock time to 17:30
      const mockDate = new Date();
      mockDate.setHours(17, 30, 0, 0);
      vi.setSystemTime(mockDate);

      const result = await service.checkOut('user-1', baseCheckOutInput);

      expect(result.status).toBe(AttendanceStatus.ON_TIME);

      vi.useRealTimers();
    });

    it('should return EARLY_LEAVE when checking out before scheduled end', async () => {
      const checkInAt = new Date();
      checkInAt.setHours(7, 30, 0, 0);
      const existingRecord = makeAttendanceRecord({ checkInAt, status: AttendanceStatus.ON_TIME });
      const updatedRecord = makeAttendanceRecord({
        checkInAt,
        checkOutAt: new Date(),
        status: AttendanceStatus.EARLY_LEAVE,
      });

      const db = buildDbMock({
        existingRecords: [existingRecord],
        updateReturns: updatedRecord,
      });

      const { service } = buildService({ db });

      // Mock time to 15:00 (before 17:00 scheduled checkout)
      const mockDate = new Date();
      mockDate.setHours(15, 0, 0, 0);
      vi.setSystemTime(mockDate);

      const result = await service.checkOut('user-1', baseCheckOutInput);

      expect(result.status).toBe(AttendanceStatus.EARLY_LEAVE);

      vi.useRealTimers();
    });

    it('should throw 404 when no open check-in found for today', async () => {
      const { service } = buildService({ existingRecords: [] });

      await expect(
        service.checkOut('user-1', baseCheckOutInput),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw 403 when device fingerprint does not match', async () => {
      const { service } = buildService({ device: makeDevice('fp-other') });

      await expect(
        service.checkOut('user-1', { ...baseCheckOutInput, deviceFingerprint: 'fp-abc123' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── createManualRecord ───────────────────────────────────────────────────────

  describe('createManualRecord', () => {
    const manualInput = {
      date: '2026-04-15',
      checkInTime: '08:00',
      checkOutTime: '17:00',
      reason: 'Forgot to check in at the office',
    };

    it('should create a manual attendance record with isManual = true', async () => {
      const manualRecord = makeAttendanceRecord({
        isManual: true,
        status: AttendanceStatus.ON_TIME,
      });

      const { service } = buildService({ insertReturns: manualRecord });

      const result = await service.createManualRecord('user-1', manualInput);

      expect(result.isManual).toBe(true);
      expect(result.status).toBe(AttendanceStatus.ON_TIME);
    });

    it('should insert with isManual flag set to true', async () => {
      const manualRecord = makeAttendanceRecord({ isManual: true });
      const db = buildDbMock({ insertReturns: manualRecord });
      const { service } = buildService({ db });

      await service.createManualRecord('user-1', manualInput);

      expect(db.insert).toHaveBeenCalled();
      const insertValues = (db.insert as ReturnType<typeof vi.fn>).mock.results[0].value;
      expect(insertValues.values).toHaveBeenCalledWith(
        expect.objectContaining({ isManual: true }),
      );
    });
  });

  // ─── getByUser ───────────────────────────────────────────────────────────────

  describe('getByUser', () => {
    it('should return paginated records for a user', async () => {
      const records = [
        makeAttendanceRecord({ id: 'att-1', userId: 'user-1' }),
        makeAttendanceRecord({ id: 'att-2', userId: 'user-1' }),
      ];

      const db = buildDbMock({ existingRecords: records });
      const { service } = buildService({ db });

      const result = await service.getByUser('user-1', { limit: 20 });

      expect(result.records).toHaveLength(2);
      expect(result.meta.hasMore).toBe(false);
      expect(result.meta.cursor).toBeNull();
    });

    it('should indicate hasMore when records exceed limit', async () => {
      // Return limit+1 records to simulate more pages
      const records = Array.from({ length: 3 }, (_, i) =>
        makeAttendanceRecord({ id: `att-${i}`, userId: 'user-1' }),
      );

      const db = buildDbMock({ existingRecords: records });
      const { service } = buildService({ db });

      const result = await service.getByUser('user-1', { limit: 2 });

      expect(result.records).toHaveLength(2);
      expect(result.meta.hasMore).toBe(true);
      expect(result.meta.cursor).not.toBeNull();
    });

    it('should return empty list when user has no records', async () => {
      const db = buildDbMock({ existingRecords: [] });
      const { service } = buildService({ db });

      const result = await service.getByUser('user-2', { limit: 20 });

      expect(result.records).toHaveLength(0);
      expect(result.meta.hasMore).toBe(false);
    });

    it('should accept cursor and date filters', async () => {
      const records = [makeAttendanceRecord({ id: 'att-1', userId: 'user-1' })];
      const db = buildDbMock({ existingRecords: records });
      const { service } = buildService({ db });

      const result = await service.getByUser('user-1', {
        startDate: '2026-04-01',
        endDate: '2026-04-30',
        cursor: new Date('2026-04-15T12:00:00').toISOString(),
        limit: 10,
      });

      expect(result.records).toBeDefined();
      expect(db.select).toHaveBeenCalled();
    });
  });

  // ─── getByBranch ─────────────────────────────────────────────────────────────

  describe('getByBranch', () => {
    it('should return paginated records for a branch', async () => {
      const records = [
        makeAttendanceRecord({ id: 'att-1', branchId: 'branch-1' }),
        makeAttendanceRecord({ id: 'att-2', branchId: 'branch-1' }),
      ];

      const db = buildDbMock({ existingRecords: records });
      const { service } = buildService({ db });

      const result = await service.getByBranch('branch-1', { limit: 20 });

      expect(result.records).toHaveLength(2);
      expect(result.meta.hasMore).toBe(false);
    });

    it('should indicate hasMore when records exceed limit', async () => {
      const records = Array.from({ length: 5 }, (_, i) =>
        makeAttendanceRecord({ id: `att-${i}`, branchId: 'branch-1' }),
      );

      const db = buildDbMock({ existingRecords: records });
      const { service } = buildService({ db });

      const result = await service.getByBranch('branch-1', { limit: 3 });

      expect(result.records).toHaveLength(3);
      expect(result.meta.hasMore).toBe(true);
      expect(result.meta.cursor).not.toBeNull();
    });

    it('should return empty list when branch has no records', async () => {
      const db = buildDbMock({ existingRecords: [] });
      const { service } = buildService({ db });

      const result = await service.getByBranch('branch-empty', { limit: 20 });

      expect(result.records).toHaveLength(0);
      expect(result.meta.hasMore).toBe(false);
    });
  });

  // ─── markAbsentForDate ───────────────────────────────────────────────────────

  describe('markAbsentForDate', () => {
    const testDate = '2026-04-14'; // Monday

    function buildAbsentDbMock(options: {
      activeUsers?: { id: string; branchId: string | null; status: string }[];
      existingAttendance?: ReturnType<typeof makeAttendanceRecord>[];
      approvedLeaves?: { id: string }[];
      specialDaysList?: { id: string; type: string; branchId: string | null }[];
    } = {}) {
      const {
        activeUsers = [],
        existingAttendance = [],
        approvedLeaves = [],
        specialDaysList = [],
      } = options;

      let callCount = 0;

      // For each user, the service queries: attendance, leave, specialDays
      // First call is "get all active users"
      const selectFn = vi.fn().mockImplementation(() => {
        callCount++;
        const currentCall = callCount;

        const limitFn = vi.fn();
        const orderByFn = vi.fn();
        const whereFn = vi.fn();
        const fromFn = vi.fn();

        // Determine what to return based on call order
        // Call 1: active users
        // Then for each user: call N+0=attendance, call N+1=leave, call N+2=specialDays
        if (currentCall === 1) {
          limitFn.mockResolvedValue(activeUsers);
          whereFn.mockReturnValue({ limit: limitFn });
          fromFn.mockReturnValue({ where: whereFn, limit: limitFn });
          orderByFn.mockReturnValue({ limit: limitFn });
        } else {
          // Figure out which check this is for the current user
          const userCallIndex = currentCall - 2; // 0-indexed after initial users call
          const checkType = userCallIndex % 3; // 0=attendance, 1=leave, 2=specialDays

          let returnData: unknown[];
          if (checkType === 0) returnData = existingAttendance;
          else if (checkType === 1) returnData = approvedLeaves;
          else returnData = specialDaysList;

          limitFn.mockResolvedValue(returnData);
          orderByFn.mockReturnValue({ limit: limitFn });
          whereFn.mockReturnValue({ limit: limitFn, orderBy: orderByFn });
          fromFn.mockReturnValue({ where: whereFn, orderBy: orderByFn, limit: limitFn });
        }

        return { from: fromFn };
      });

      const insertReturningFn = vi.fn().mockResolvedValue([]);
      const insertValuesFn = vi.fn().mockReturnValue({ returning: insertReturningFn });
      const insertFn = vi.fn().mockReturnValue({ values: insertValuesFn });

      return {
        select: selectFn,
        insert: insertFn,
        update: vi.fn(),
        delete: vi.fn(),
      };
    }

    it('should mark absent for users with no record and no leave on a workday', async () => {
      const activeUsers = [
        { id: 'user-1', branchId: 'branch-1', status: 'active', name: 'Alice', email: 'alice@test.com', role: 'employee', createdAt: new Date(), updatedAt: new Date(), emailVerified: false, image: null, employeeCode: null },
      ];

      const db = buildAbsentDbMock({
        activeUsers,
        existingAttendance: [],  // no existing record
        approvedLeaves: [],       // no leave
        specialDaysList: [],      // no holiday
      });

      const branchesService = {
        findById: vi.fn().mockResolvedValue(makeBranch()),
        getWifiConfigs: vi.fn().mockResolvedValue([]),
      };
      const devicesService = { getActiveDevice: vi.fn() };
      const service = new AttendanceService(db as never, branchesService as never, devicesService as never);

      const result = await service.markAbsentForDate(testDate);

      expect(result.marked).toBe(1);
      expect(result.skipped).toBe(0);
      expect(db.insert).toHaveBeenCalledTimes(1);
    });

    it('should skip users who already have an attendance record', async () => {
      const activeUsers = [
        { id: 'user-1', branchId: 'branch-1', status: 'active', name: 'Alice', email: 'alice@test.com', role: 'employee', createdAt: new Date(), updatedAt: new Date(), emailVerified: false, image: null, employeeCode: null },
      ];

      const existingAttendance = [makeAttendanceRecord({ userId: 'user-1' })];

      const db = buildAbsentDbMock({
        activeUsers,
        existingAttendance,
        approvedLeaves: [],
        specialDaysList: [],
      });

      const branchesService = {
        findById: vi.fn().mockResolvedValue(makeBranch()),
        getWifiConfigs: vi.fn().mockResolvedValue([]),
      };
      const devicesService = { getActiveDevice: vi.fn() };
      const service = new AttendanceService(db as never, branchesService as never, devicesService as never);

      const result = await service.markAbsentForDate(testDate);

      expect(result.marked).toBe(0);
      expect(result.skipped).toBe(1);
      expect(db.insert).not.toHaveBeenCalled();
    });

    it('should skip users who have approved leave', async () => {
      const activeUsers = [
        { id: 'user-1', branchId: 'branch-1', status: 'active', name: 'Alice', email: 'alice@test.com', role: 'employee', createdAt: new Date(), updatedAt: new Date(), emailVerified: false, image: null, employeeCode: null },
      ];

      const approvedLeaves = [{ id: 'leave-1', userId: 'user-1', status: 'approved', startDate: testDate, endDate: testDate }];

      const db = buildAbsentDbMock({
        activeUsers,
        existingAttendance: [],
        approvedLeaves,
        specialDaysList: [],
      });

      const branchesService = {
        findById: vi.fn().mockResolvedValue(makeBranch()),
        getWifiConfigs: vi.fn().mockResolvedValue([]),
      };
      const devicesService = { getActiveDevice: vi.fn() };
      const service = new AttendanceService(db as never, branchesService as never, devicesService as never);

      const result = await service.markAbsentForDate(testDate);

      expect(result.marked).toBe(0);
      expect(result.skipped).toBe(1);
      expect(db.insert).not.toHaveBeenCalled();
    });

    it('should skip users on a public holiday', async () => {
      const activeUsers = [
        { id: 'user-1', branchId: 'branch-1', status: 'active', name: 'Alice', email: 'alice@test.com', role: 'employee', createdAt: new Date(), updatedAt: new Date(), emailVerified: false, image: null, employeeCode: null },
      ];

      const specialDaysList = [{ id: 'sd-1', type: 'holiday', branchId: null, scope: 'system', date: testDate, title: 'National Holiday', createdAt: new Date() }];

      const db = buildAbsentDbMock({
        activeUsers,
        existingAttendance: [],
        approvedLeaves: [],
        specialDaysList,
      });

      const branchesService = {
        findById: vi.fn().mockResolvedValue(makeBranch()),
        getWifiConfigs: vi.fn().mockResolvedValue([]),
      };
      const devicesService = { getActiveDevice: vi.fn() };
      const service = new AttendanceService(db as never, branchesService as never, devicesService as never);

      const result = await service.markAbsentForDate(testDate);

      expect(result.marked).toBe(0);
      expect(result.skipped).toBe(1);
      expect(db.insert).not.toHaveBeenCalled();
    });

    it('should skip users on branch_off for their branch', async () => {
      const activeUsers = [
        { id: 'user-1', branchId: 'branch-1', status: 'active', name: 'Alice', email: 'alice@test.com', role: 'employee', createdAt: new Date(), updatedAt: new Date(), emailVerified: false, image: null, employeeCode: null },
      ];

      const specialDaysList = [{ id: 'sd-1', type: 'branch_off', branchId: 'branch-1', scope: 'branch', date: testDate, title: 'Branch Day Off', createdAt: new Date() }];

      const db = buildAbsentDbMock({
        activeUsers,
        existingAttendance: [],
        approvedLeaves: [],
        specialDaysList,
      });

      const branchesService = {
        findById: vi.fn().mockResolvedValue(makeBranch()),
        getWifiConfigs: vi.fn().mockResolvedValue([]),
      };
      const devicesService = { getActiveDevice: vi.fn() };
      const service = new AttendanceService(db as never, branchesService as never, devicesService as never);

      const result = await service.markAbsentForDate(testDate);

      expect(result.marked).toBe(0);
      expect(result.skipped).toBe(1);
      expect(db.insert).not.toHaveBeenCalled();
    });

    it('should skip users with no branchId', async () => {
      const activeUsers = [
        { id: 'user-1', branchId: null, status: 'active', name: 'Alice', email: 'alice@test.com', role: 'employee', createdAt: new Date(), updatedAt: new Date(), emailVerified: false, image: null, employeeCode: null },
      ];

      const db = buildAbsentDbMock({ activeUsers });

      const branchesService = {
        findById: vi.fn().mockResolvedValue(makeBranch()),
        getWifiConfigs: vi.fn().mockResolvedValue([]),
      };
      const devicesService = { getActiveDevice: vi.fn() };
      const service = new AttendanceService(db as never, branchesService as never, devicesService as never);

      const result = await service.markAbsentForDate(testDate);

      expect(result.marked).toBe(0);
      expect(result.skipped).toBe(0); // filtered before loop, not counted as skipped
      expect(db.insert).not.toHaveBeenCalled();
    });
  });
});
