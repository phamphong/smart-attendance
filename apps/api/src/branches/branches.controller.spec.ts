import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  UserRole,
  LocationMethod,
  createBranchSchema,
  addWifiConfigSchema,
  workScheduleSchema,
} from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

// ─── Mock service module to avoid DB import side effects ─────────────────────
vi.mock('./branches.service');

import { BranchesController } from './branches.controller';
import { BranchesService } from './branches.service';

// ─── Mock users ───────────────────────────────────────────────────────────────

const adminUser = { id: 'admin-1', role: UserRole.ADMIN };
const managerUser = { id: 'manager-1', role: UserRole.MANAGER };
const employeeUser = { id: 'emp-1', role: UserRole.EMPLOYEE };

const mockBranch = {
  id: 'branch-1',
  name: 'HQ',
  address: '123 Main St',
  latitude: 10.5,
  longitude: 106.5,
  geofenceRadius: 100,
  locationMethod: LocationMethod.WIFI_ONLY,
  workSchedule: null,
  createdAt: new Date(),
};

const validWorkSchedule = {
  monday: { check_in: '09:00', check_out: '18:00' },
  tuesday: { check_in: '09:00', check_out: '18:00' },
  wednesday: { check_in: '09:00', check_out: '18:00' },
  thursday: { check_in: '09:00', check_out: '18:00' },
  friday: { check_in: '09:00', check_out: '18:00' },
  saturday: null,
  sunday: null,
};

const validCreateInput = {
  name: 'HQ',
  address: '123 Main St',
  latitude: 10.5,
  longitude: 106.5,
  geofenceRadius: 100,
  locationMethod: LocationMethod.WIFI_ONLY,
  workSchedule: validWorkSchedule,
};

const mockWifiConfig = { id: 'wifi-1', branchId: 'branch-1', ssid: 'OfficeWifi', bssid: null };
const mockPaginated = { data: [mockBranch], meta: { nextCursor: null, total: 1 } };

describe('BranchesController', () => {
  let controller: BranchesController;
  let service: BranchesService;

  beforeEach(() => {
    service = new BranchesService(null as never);
    controller = new BranchesController(service);
  });

  // ─── POST / ───────────────────────────────────────────────────────────────────

  describe('create', () => {
    it('should allow admin to create a branch', async () => {
      vi.spyOn(service, 'create').mockResolvedValue(mockBranch);

      const result = await controller.create(adminUser, validCreateInput);

      expect(service.create).toHaveBeenCalledWith(validCreateInput);
      expect(result).toEqual({ data: mockBranch, meta: null, error: null });
    });

    it('should throw ForbiddenException for manager', async () => {
      await expect(controller.create(managerUser, validCreateInput)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(controller.create(employeeUser, validCreateInput)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('ZodValidationPipe rejects missing name', () => {
      const pipe = new ZodValidationPipe(createBranchSchema);

      expect(() => pipe.transform({ address: 'test', workSchedule: validWorkSchedule })).toThrow(
        BadRequestException,
      );
    });
  });

  // ─── GET / ────────────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('should return paginated branch list', async () => {
      vi.spyOn(service, 'findAll').mockResolvedValue(mockPaginated);

      const result = await controller.findAll(undefined, undefined);

      expect(service.findAll).toHaveBeenCalledWith({ cursor: undefined, limit: 20 });
      expect(result).toEqual({
        data: mockPaginated.data,
        meta: mockPaginated.meta,
        error: null,
      });
    });

    it('should parse limit from query string', async () => {
      vi.spyOn(service, 'findAll').mockResolvedValue(mockPaginated);

      await controller.findAll('cursor-abc', '10');

      expect(service.findAll).toHaveBeenCalledWith({ cursor: 'cursor-abc', limit: 10 });
    });
  });

  // ─── GET /:id ────────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('should return branch by id', async () => {
      vi.spyOn(service, 'findById').mockResolvedValue(mockBranch);

      const result = await controller.findById('branch-1');

      expect(service.findById).toHaveBeenCalledWith('branch-1');
      expect(result).toEqual({ data: mockBranch, meta: null, error: null });
    });
  });

  // ─── PATCH /:id ───────────────────────────────────────────────────────────────

  describe('update', () => {
    it('should allow admin to update a branch', async () => {
      const updated = { ...mockBranch, name: 'Updated HQ' };
      vi.spyOn(service, 'update').mockResolvedValue(updated);

      const result = await controller.update('branch-1', adminUser, { name: 'Updated HQ' });

      expect(result).toEqual({ data: updated, meta: null, error: null });
    });

    it('should throw ForbiddenException for manager', async () => {
      await expect(
        controller.update('branch-1', managerUser, { name: 'x' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.update('branch-1', employeeUser, { name: 'x' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException for geofenceRadius out of range', async () => {
      await expect(
        controller.update('branch-1', adminUser, { geofenceRadius: 99999 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ─── DELETE /:id ─────────────────────────────────────────────────────────────

  describe('delete', () => {
    it('should allow admin to delete a branch', async () => {
      vi.spyOn(service, 'delete').mockResolvedValue({ success: true });

      const result = await controller.delete('branch-1', adminUser);

      expect(service.delete).toHaveBeenCalledWith('branch-1');
      expect(result).toEqual({ data: { success: true }, meta: null, error: null });
    });

    it('should throw ForbiddenException for manager', async () => {
      await expect(controller.delete('branch-1', managerUser)).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(controller.delete('branch-1', employeeUser)).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── POST /:id/wifi ───────────────────────────────────────────────────────────

  describe('addWifiConfig', () => {
    const validWifiInput = { ssid: 'OfficeWifi' };

    it('should allow admin to add wifi config', async () => {
      vi.spyOn(service, 'addWifiConfig').mockResolvedValue(mockWifiConfig);

      const result = await controller.addWifiConfig('branch-1', adminUser, validWifiInput);

      expect(service.addWifiConfig).toHaveBeenCalledWith('branch-1', validWifiInput);
      expect(result).toEqual({ data: mockWifiConfig, meta: null, error: null });
    });

    it('should allow manager to add wifi config', async () => {
      vi.spyOn(service, 'addWifiConfig').mockResolvedValue(mockWifiConfig);

      const result = await controller.addWifiConfig('branch-1', managerUser, validWifiInput);

      expect(result).toEqual({ data: mockWifiConfig, meta: null, error: null });
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.addWifiConfig('branch-1', employeeUser, validWifiInput),
      ).rejects.toThrow(ForbiddenException);
    });

    it('ZodValidationPipe rejects missing ssid', () => {
      const pipe = new ZodValidationPipe(addWifiConfigSchema);

      expect(() => pipe.transform({})).toThrow(BadRequestException);
    });
  });

  // ─── GET /:id/wifi ────────────────────────────────────────────────────────────

  describe('getWifiConfigs', () => {
    it('should return wifi configs for a branch', async () => {
      vi.spyOn(service, 'getWifiConfigs').mockResolvedValue([mockWifiConfig]);

      const result = await controller.getWifiConfigs('branch-1');

      expect(service.getWifiConfigs).toHaveBeenCalledWith('branch-1');
      expect(result).toEqual({ data: [mockWifiConfig], meta: null, error: null });
    });
  });

  // ─── PATCH /:id/schedule ─────────────────────────────────────────────────────

  describe('updateSchedule', () => {
    it('should allow admin to update schedule', async () => {
      vi.spyOn(service, 'updateWorkSchedule').mockResolvedValue(mockBranch);

      const result = await controller.updateSchedule('branch-1', adminUser, validWorkSchedule);

      expect(service.updateWorkSchedule).toHaveBeenCalledWith('branch-1', validWorkSchedule);
      expect(result).toEqual({ data: mockBranch, meta: null, error: null });
    });

    it('should allow manager to update schedule', async () => {
      vi.spyOn(service, 'updateWorkSchedule').mockResolvedValue(mockBranch);

      const result = await controller.updateSchedule('branch-1', managerUser, validWorkSchedule);

      expect(result).toEqual({ data: mockBranch, meta: null, error: null });
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.updateSchedule('branch-1', employeeUser, validWorkSchedule),
      ).rejects.toThrow(ForbiddenException);
    });

    it('ZodValidationPipe rejects invalid time format in schedule', () => {
      const pipe = new ZodValidationPipe(workScheduleSchema);

      expect(() =>
        pipe.transform({
          monday: { check_in: '9am', check_out: '6pm' },
          tuesday: null,
          wednesday: null,
          thursday: null,
          friday: null,
          saturday: null,
          sunday: null,
        }),
      ).toThrow(BadRequestException);
    });
  });
});
