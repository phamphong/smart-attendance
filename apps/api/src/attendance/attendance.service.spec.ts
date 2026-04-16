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
}));

// Mock drizzle-orm operators
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'eq' })),
  and: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'and' })),
  gte: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'gte' })),
  lt: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lt' })),
  isNull: vi.fn((field: unknown) => ({ field, type: 'isNull' })),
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
} = {}) {
  const { existingRecords = [], insertReturns, updateReturns } = options;

  const limitFn = vi.fn().mockResolvedValue(existingRecords);
  const whereFn = vi.fn().mockReturnValue({ limit: limitFn });
  const fromFn = vi.fn().mockReturnValue({ where: whereFn });
  const selectFn = vi.fn().mockReturnValue({ from: fromFn });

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
});
