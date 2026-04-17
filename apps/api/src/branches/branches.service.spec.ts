import { describe, it, expect, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { LocationMethod } from '@smart-attendance/shared';

// Mock the database providers module to avoid postgres connection on import
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db to avoid postgres client on import
vi.mock('@smart-attendance/db', () => ({
  branches: {
    id: 'id',
    name: 'name',
    address: 'address',
    latitude: 'latitude',
    longitude: 'longitude',
    geofenceRadius: 'geofenceRadius',
    locationMethod: 'locationMethod',
    workSchedule: 'workSchedule',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
  branchWifiConfigs: {
    id: 'id',
    branchId: 'branchId',
    ssid: 'ssid',
    bssid: 'bssid',
    createdAt: 'createdAt',
  },
}));

// Mock drizzle-orm operators
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'eq' })),
  and: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'and' })),
  desc: vi.fn((field: unknown) => ({ field, type: 'desc' })),
  lt: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lt' })),
  inArray: vi.fn((field: unknown, values: unknown) => ({ field, values, type: 'inArray' })),
}));

import { BranchesService } from './branches.service';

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
  address: string;
  latitude: number;
  longitude: number;
  geofenceRadius: number;
  locationMethod: LocationMethod;
  workSchedule: typeof defaultWorkSchedule;
  createdAt: Date;
  updatedAt: Date;
}> = {}) {
  const now = new Date();
  return {
    id: 'branch-1',
    name: 'HQ Branch',
    address: '123 Main St',
    latitude: 10.0,
    longitude: 106.0,
    geofenceRadius: 100,
    locationMethod: LocationMethod.WIFI_ONLY,
    workSchedule: defaultWorkSchedule,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeWifiConfig(overrides: Partial<{
  id: string;
  branchId: string;
  ssid: string;
  bssid: string;
  createdAt: Date;
}> = {}) {
  return {
    id: 'wifi-1',
    branchId: 'branch-1',
    ssid: 'MyNetwork',
    bssid: 'AA:BB:CC:DD:EE:FF',
    createdAt: new Date(),
    ...overrides,
  };
}

// ─── DB Mock Builder ───────────────────────────────────────────────────────────

function buildDbMock(options: {
  existingBranch?: ReturnType<typeof makeBranch> | null;
  insertBranchReturns?: ReturnType<typeof makeBranch>;
  updateBranchReturns?: ReturnType<typeof makeBranch>;
  existingWifi?: ReturnType<typeof makeWifiConfig>[];
  insertWifiReturns?: ReturnType<typeof makeWifiConfig>;
} = {}) {
  const {
    existingBranch,
    insertBranchReturns,
    updateBranchReturns,
    existingWifi = [],
    insertWifiReturns,
  } = options;

  // Branch row flows through `.limit()` / `.orderBy().limit()`.
  // Wifi hydration flows through `.where(...)` awaited directly (no limit),
  // or `.from(branchWifiConfigs).where(inArray(...))` (findAll path).
  // A thenable is returned from .where() that:
  //   - resolves to existingWifi when awaited directly
  //   - exposes .limit() that returns the branches-row promise
  const branchRows = existingBranch ? [existingBranch] : [];
  const limitFn = vi.fn().mockImplementation(() => Promise.resolve(branchRows));
  const orderByFn = vi.fn().mockReturnValue({ limit: limitFn });
  const whereThenable = () => {
    const p = Promise.resolve(existingWifi);
    return Object.assign(p, { limit: limitFn, orderBy: orderByFn });
  };
  const whereFnForSelect = vi.fn().mockImplementation(() => whereThenable());
  const dynamicOrderByFn = vi.fn().mockReturnValue({ limit: limitFn });
  const dynamicWhereFn = vi.fn().mockReturnValue({ orderBy: dynamicOrderByFn });
  const dynamicFn = vi.fn().mockReturnValue({
    where: dynamicWhereFn,
    orderBy: dynamicOrderByFn,
  });
  const fromFn = vi.fn().mockReturnValue({
    where: whereFnForSelect,
    orderBy: vi.fn().mockReturnValue({ limit: limitFn }),
    $dynamic: dynamicFn,
  });
  const selectFn = vi.fn().mockReturnValue({ from: fromFn });

  // update chain: db.update().set().where().returning()
  const updateReturningFn = vi.fn().mockResolvedValue(
    updateBranchReturns ? [updateBranchReturns] : [],
  );
  const updateWhereFn = vi.fn().mockReturnValue({ returning: updateReturningFn });
  const updateSetFn = vi.fn().mockReturnValue({ where: updateWhereFn });
  const updateFn = vi.fn().mockReturnValue({ set: updateSetFn });

  // insert chain: db.insert().values().returning()
  const insertReturningFn = vi.fn().mockImplementation(() => {
    // Return wifi config or branch based on what was inserted
    if (insertWifiReturns) {
      return Promise.resolve([insertWifiReturns]);
    }
    return Promise.resolve(insertBranchReturns ? [insertBranchReturns] : []);
  });
  const insertValuesFn = vi.fn().mockReturnValue({ returning: insertReturningFn });
  const insertFn = vi.fn().mockReturnValue({ values: insertValuesFn });

  // delete chain: db.delete().where()
  const deleteWhereFn = vi.fn().mockResolvedValue(undefined);
  const deleteFn = vi.fn().mockReturnValue({ where: deleteWhereFn });

  // For wifi queries: different where result
  const wifiLimitFn = vi.fn().mockResolvedValue(existingWifi.slice(0, 1));
  const wifiWhereFn = vi.fn().mockReturnValue({
    limit: wifiLimitFn,
    then: (resolve: (v: typeof existingWifi) => unknown) => Promise.resolve(existingWifi).then(resolve),
  });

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
      wifiLimitFn,
      wifiWhereFn,
    },
  };
}

// ─── Tests ─────────────────────────────────────────────────────────────────────

describe('BranchesService', () => {
  const createInput = {
    name: 'HQ Branch',
    address: '123 Main St',
    latitude: 10.0,
    longitude: 106.0,
    geofenceRadius: 100,
    locationMethod: LocationMethod.WIFI_ONLY,
    workSchedule: defaultWorkSchedule,
  };

  // ─── create ──────────────────────────────────────────────────────────────────

  describe('create', () => {
    it('should insert a new branch and return it', async () => {
      const newBranch = makeBranch({ id: 'branch-new', name: createInput.name });
      const db = buildDbMock({ insertBranchReturns: newBranch });

      const service = new BranchesService(db as never);
      const result = await service.create(createInput);

      expect(db.insert).toHaveBeenCalled();
      expect(result).toEqual(newBranch);
    });
  });

  // ─── findAll ─────────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('should return branches with pagination meta when no cursor', async () => {
      const branch = makeBranch();
      const db = buildDbMock({ existingBranch: branch });

      const service = new BranchesService(db as never);
      const result = await service.findAll({ limit: 20 });

      expect(result).toHaveProperty('data');
      expect(result).toHaveProperty('meta');
      expect(result.meta).toHaveProperty('hasMore');
      expect(result.meta).toHaveProperty('cursor');
    });

    it('should indicate hasMore=false when results <= limit', async () => {
      const branch = makeBranch();
      const db = buildDbMock({ existingBranch: branch });

      const service = new BranchesService(db as never);
      const result = await service.findAll({ limit: 20 });

      // 1 item returned, limit 20 → hasMore = false
      expect(result.meta.hasMore).toBe(false);
    });

    it('should apply cursor when provided', async () => {
      const branch = makeBranch();
      const db = buildDbMock({ existingBranch: branch });

      const service = new BranchesService(db as never);
      const cursor = new Date().toISOString();
      const result = await service.findAll({ cursor, limit: 10 });

      expect(result).toHaveProperty('data');
    });
  });

  // ─── findById ────────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('should return a branch when found', async () => {
      const branch = makeBranch({ id: 'branch-1' });
      const db = buildDbMock({ existingBranch: branch });

      const service = new BranchesService(db as never);
      const result = await service.findById('branch-1');

      expect(result).toEqual({ ...branch, wifiConfigs: [] });
    });

    it('should throw NotFoundException when branch does not exist', async () => {
      const db = buildDbMock({ existingBranch: null });

      const service = new BranchesService(db as never);

      await expect(service.findById('non-existent')).rejects.toThrow(NotFoundException);
    });
  });

  // ─── update ──────────────────────────────────────────────────────────────────

  describe('update', () => {
    it('should update an existing branch and return the updated record', async () => {
      // After update, the service re-reads via findById which returns the
      // existing row + hydrated wifiConfigs (our mock's "branch row" source).
      const existing = makeBranch({ id: 'branch-1', name: 'New Name' });
      const db = buildDbMock({ existingBranch: existing, updateBranchReturns: existing });

      const service = new BranchesService(db as never);
      const result = await service.update('branch-1', { name: 'New Name' });

      expect(db.update).toHaveBeenCalled();
      expect(result).toEqual({ ...existing, wifiConfigs: [] });
    });

    it('should throw NotFoundException when updating a non-existent branch', async () => {
      const db = buildDbMock({ existingBranch: null });

      const service = new BranchesService(db as never);

      await expect(service.update('non-existent', { name: 'Test' })).rejects.toThrow(NotFoundException);
    });
  });

  // ─── delete ──────────────────────────────────────────────────────────────────

  describe('delete', () => {
    it('should delete a branch and return success', async () => {
      const existing = makeBranch({ id: 'branch-1' });
      const db = buildDbMock({ existingBranch: existing });

      const service = new BranchesService(db as never);
      const result = await service.delete('branch-1');

      expect(db.delete).toHaveBeenCalled();
      expect(result).toEqual({ success: true });
    });

    it('should throw NotFoundException when deleting a non-existent branch', async () => {
      const db = buildDbMock({ existingBranch: null });

      const service = new BranchesService(db as never);

      await expect(service.delete('non-existent')).rejects.toThrow(NotFoundException);
    });
  });

  // ─── WiFi Config ─────────────────────────────────────────────────────────────

  describe('addWifiConfig', () => {
    it('should insert a WiFi config for a branch and return it', async () => {
      const existing = makeBranch({ id: 'branch-1' });
      const wifiConfig = makeWifiConfig({ id: 'wifi-new', branchId: 'branch-1' });
      const db = buildDbMock({ existingBranch: existing, insertWifiReturns: wifiConfig });

      const service = new BranchesService(db as never);
      const result = await service.addWifiConfig('branch-1', { ssid: 'MyNetwork', bssid: 'AA:BB:CC:DD:EE:FF' });

      expect(db.insert).toHaveBeenCalled();
      expect(result).toEqual(wifiConfig);
    });

    it('should throw NotFoundException when branch does not exist', async () => {
      const db = buildDbMock({ existingBranch: null });

      const service = new BranchesService(db as never);

      await expect(
        service.addWifiConfig('non-existent', { ssid: 'MyNetwork' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('removeWifiConfig', () => {
    it('should delete a WiFi config and return success', async () => {
      const wifiConfig = makeWifiConfig({ id: 'wifi-1' });
      // Build a db mock where selecting wifi config returns the item
      const db = buildDbMock({ existingWifi: [wifiConfig] });

      // Override select to return the wifi config for removeWifiConfig's lookup
      const limitFn = vi.fn().mockResolvedValue([wifiConfig]);
      const whereFn = vi.fn().mockReturnValue({ limit: limitFn });
      const fromFn = vi.fn().mockReturnValue({ where: whereFn });
      db.select = vi.fn().mockReturnValue({ from: fromFn });

      const service = new BranchesService(db as never);
      const result = await service.removeWifiConfig('wifi-1');

      expect(result).toEqual({ success: true });
    });

    it('should throw NotFoundException when WiFi config does not exist', async () => {
      const db = buildDbMock({});
      // Override select to return empty
      const limitFn = vi.fn().mockResolvedValue([]);
      const whereFn = vi.fn().mockReturnValue({ limit: limitFn });
      const fromFn = vi.fn().mockReturnValue({ where: whereFn });
      db.select = vi.fn().mockReturnValue({ from: fromFn });

      const service = new BranchesService(db as never);

      await expect(service.removeWifiConfig('non-existent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getWifiConfigs', () => {
    it('should return all WiFi configs for a branch', async () => {
      const existing = makeBranch({ id: 'branch-1' });
      const wifiConfigs = [
        makeWifiConfig({ id: 'wifi-1', branchId: 'branch-1' }),
        makeWifiConfig({ id: 'wifi-2', branchId: 'branch-1', ssid: 'SecondNet' }),
      ];

      // Override select to return branch on first call, wifi configs on second call
      let callCount = 0;
      const branchLimitFn = vi.fn().mockResolvedValue([existing]);
      const branchWhereFn = vi.fn().mockReturnValue({ limit: branchLimitFn });
      const branchFromFn = vi.fn().mockReturnValue({ where: branchWhereFn });

      // For wifi query: db.select().from().where() is directly awaited (no .limit())
      // The drizzle query builder is a thenable when awaited directly
      const wifiQueryResult = Promise.resolve(wifiConfigs);
      const wifiWhereFn = vi.fn().mockReturnValue(wifiQueryResult);
      const wifiFromFn = vi.fn().mockReturnValue({ where: wifiWhereFn });

      const db = buildDbMock({});
      db.select = vi.fn().mockImplementation(() => {
        callCount++;
        if (callCount === 1) return { from: branchFromFn };
        return { from: wifiFromFn };
      });

      const service = new BranchesService(db as never);
      const result = await service.getWifiConfigs('branch-1');

      expect(Array.isArray(result)).toBe(true);
    });
  });

  // ─── Work Schedule ────────────────────────────────────────────────────────────

  describe('updateWorkSchedule', () => {
    it('should update work schedule and return updated branch', async () => {
      const existing = makeBranch({ id: 'branch-1' });
      const newSchedule = {
        ...defaultWorkSchedule,
        saturday: { check_in: '09:00', check_out: '13:00' },
      };
      const updated = makeBranch({ id: 'branch-1', workSchedule: newSchedule });
      const db = buildDbMock({ existingBranch: existing, updateBranchReturns: updated });

      const service = new BranchesService(db as never);
      const result = await service.updateWorkSchedule('branch-1', newSchedule);

      expect(db.update).toHaveBeenCalled();
      expect(result).toEqual(updated);
    });

    it('should throw NotFoundException when branch does not exist', async () => {
      const db = buildDbMock({ existingBranch: null });

      const service = new BranchesService(db as never);

      await expect(
        service.updateWorkSchedule('non-existent', defaultWorkSchedule),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
