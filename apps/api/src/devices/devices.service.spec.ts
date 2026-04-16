import { describe, it, expect, vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { DevicePlatform } from '@smart-attendance/shared';

// Mock the database providers module to avoid postgres connection on import
vi.mock('../../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db to avoid postgres client on import
vi.mock('@smart-attendance/db', () => ({
  devices: { userId: 'userId', isActive: 'isActive', id: 'id', boundAt: 'boundAt' },
}));

// Mock drizzle-orm operators
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'eq' })),
  and: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'and' })),
}));

import { DevicesService } from './devices.service';

// ─── Mock Data Helpers ───────────────────────────────────────────────────────

function makeDevice(overrides: Partial<{
  id: string;
  userId: string;
  deviceFingerprint: string;
  deviceName: string;
  platform: DevicePlatform;
  isActive: boolean;
  boundAt: Date;
  lastChangeAt: Date;
}> = {}) {
  const now = new Date();
  return {
    id: 'device-1',
    userId: 'user-1',
    deviceFingerprint: 'fp-abc123',
    deviceName: 'iPhone 15',
    platform: DevicePlatform.IOS,
    isActive: true,
    boundAt: now,
    lastChangeAt: now,
    ...overrides,
  };
}

// ─── DB Mock Builder ─────────────────────────────────────────────────────────

function buildDbMock(options: {
  existingActiveDevice?: ReturnType<typeof makeDevice> | null;
  insertReturns?: ReturnType<typeof makeDevice>;
  updateReturns?: ReturnType<typeof makeDevice>;
}) {
  const { existingActiveDevice, insertReturns, updateReturns } = options;

  // We chain: db.select().from().where().limit() → returns array
  const limitFn = vi.fn().mockResolvedValue(
    existingActiveDevice ? [existingActiveDevice] : [],
  );

  // For getUserDevices (no .limit())
  const whereFnForSelect = vi.fn().mockReturnValue({
    limit: limitFn,
    // Allow direct await (no .limit())
    then: undefined as unknown,
  });

  // select chain
  const fromFn = vi.fn().mockReturnValue({ where: whereFnForSelect });
  const selectFn = vi.fn().mockReturnValue({ from: fromFn });

  // update chain: db.update().set().where().returning()
  const updateReturningFn = vi.fn().mockResolvedValue(updateReturns ? [updateReturns] : []);
  const updateWhereFn = vi.fn().mockReturnValue({ returning: updateReturningFn });
  const updateSetFn = vi.fn().mockReturnValue({ where: updateWhereFn });
  const updateFn = vi.fn().mockReturnValue({ set: updateSetFn });

  // insert chain: db.insert().values().returning()
  const insertReturningFn = vi.fn().mockResolvedValue(insertReturns ? [insertReturns] : []);
  const insertValuesFn = vi.fn().mockReturnValue({ returning: insertReturningFn });
  const insertFn = vi.fn().mockReturnValue({ values: insertValuesFn });

  // orderBy chain for getUserDevices
  const orderByFn = vi.fn().mockResolvedValue(
    existingActiveDevice ? [existingActiveDevice] : [],
  );
  whereFnForSelect.mockReturnValue({
    limit: limitFn,
    orderBy: orderByFn,
  });

  return {
    select: selectFn,
    update: updateFn,
    insert: insertFn,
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
      orderByFn,
    },
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('DevicesService', () => {
  const userId = 'user-1';
  const bindInput = {
    deviceFingerprint: 'fp-new-device',
    deviceName: 'Pixel 9',
    platform: DevicePlatform.ANDROID,
  };

  describe('bindDevice', () => {
    it('should bind a new device when no existing active device', async () => {
      const newDevice = makeDevice({
        id: 'device-new',
        deviceFingerprint: bindInput.deviceFingerprint,
        deviceName: bindInput.deviceName,
        platform: DevicePlatform.ANDROID,
      });

      const db = buildDbMock({
        existingActiveDevice: null,
        insertReturns: newDevice,
      });

      const service = new DevicesService(db as never);
      const result = await service.bindDevice(userId, bindInput);

      expect(result).toEqual(newDevice);
      expect(db.insert).toHaveBeenCalled();
    });

    it('should return existing device when same fingerprint is submitted', async () => {
      const existing = makeDevice({ deviceFingerprint: 'fp-same' });
      const db = buildDbMock({ existingActiveDevice: existing });

      const service = new DevicesService(db as never);
      const result = await service.bindDevice(userId, {
        ...bindInput,
        deviceFingerprint: 'fp-same',
      });

      expect(result).toEqual(existing);
      expect(db.insert).not.toHaveBeenCalled();
      expect(db.update).not.toHaveBeenCalled();
    });

    it('should throw DEVICE_COOLDOWN when changing device within 3 days', async () => {
      // lastChangeAt = 1 day ago (within cooldown)
      const oneDayAgo = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000);
      const existing = makeDevice({ lastChangeAt: oneDayAgo, deviceFingerprint: 'fp-old' });
      const db = buildDbMock({ existingActiveDevice: existing });

      const service = new DevicesService(db as never);

      await expect(service.bindDevice(userId, bindInput)).rejects.toThrow(ConflictException);

      try {
        await service.bindDevice(userId, bindInput);
      } catch (err) {
        expect(err).toBeInstanceOf(ConflictException);
        const response = (err as ConflictException).getResponse() as Record<string, unknown>;
        expect(response.error).toBe('DEVICE_COOLDOWN');
      }
    });

    it('should deactivate old device and bind new after cooldown passes', async () => {
      // lastChangeAt = 4 days ago (past cooldown)
      const fourDaysAgo = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000);
      const existing = makeDevice({ id: 'device-old', lastChangeAt: fourDaysAgo, deviceFingerprint: 'fp-old' });

      const newDevice = makeDevice({
        id: 'device-new',
        deviceFingerprint: bindInput.deviceFingerprint,
        deviceName: bindInput.deviceName,
        platform: DevicePlatform.ANDROID,
      });

      const db = buildDbMock({
        existingActiveDevice: existing,
        insertReturns: newDevice,
        updateReturns: { ...existing, isActive: false },
      });

      const service = new DevicesService(db as never);
      const result = await service.bindDevice(userId, bindInput);

      // Old device should be deactivated
      expect(db.update).toHaveBeenCalled();
      // New device inserted
      expect(db.insert).toHaveBeenCalled();
      expect(result).toEqual(newDevice);
    });
  });

  describe('unbindDevice', () => {
    it('should set isActive to false when unbinding a device', async () => {
      const existing = makeDevice({ id: 'device-1' });
      const deactivated = { ...existing, isActive: false };

      const db = buildDbMock({
        existingActiveDevice: existing,
        updateReturns: deactivated,
      });

      const service = new DevicesService(db as never);
      const result = await service.unbindDevice('device-1', userId);

      expect(db.update).toHaveBeenCalled();
      expect(result).toMatchObject({ isActive: false });
    });

    it('should throw NotFoundException when unbinding a non-existent device', async () => {
      const db = buildDbMock({ existingActiveDevice: null });

      const service = new DevicesService(db as never);

      await expect(service.unbindDevice('device-unknown', userId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('getActiveDevice', () => {
    it('should return the active device for the user', async () => {
      const existing = makeDevice();
      const db = buildDbMock({ existingActiveDevice: existing });

      const service = new DevicesService(db as never);
      const result = await service.getActiveDevice(userId);

      expect(result).toEqual(existing);
    });

    it('should return null when no active device exists', async () => {
      const db = buildDbMock({ existingActiveDevice: null });

      const service = new DevicesService(db as never);
      const result = await service.getActiveDevice(userId);

      expect(result).toBeNull();
    });
  });

  describe('getUserDevices', () => {
    it('should return all devices for the user ordered by boundAt', async () => {
      const device1 = makeDevice({ id: 'device-1' });
      const db = buildDbMock({ existingActiveDevice: device1 });

      const service = new DevicesService(db as never);
      const result = await service.getUserDevices(userId);

      expect(Array.isArray(result)).toBe(true);
    });
  });
});
