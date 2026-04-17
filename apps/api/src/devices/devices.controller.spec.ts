import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DevicePlatform, UserRole, bindDeviceSchema } from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

// ─── Mock service module to avoid DB import side effects ─────────────────────
vi.mock('./devices.service');

import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';

// ─── Mock users ───────────────────────────────────────────────────────────────

const adminUser = { id: 'admin-1', role: UserRole.ADMIN, email: 'admin@test.com' };
const employeeUser = { id: 'emp-1', role: UserRole.EMPLOYEE, email: 'emp@test.com' };

const mockDevice = {
  id: 'device-1',
  userId: 'emp-1',
  deviceFingerprint: 'fp-abc123',
  deviceName: 'iPhone 15',
  platform: DevicePlatform.IOS,
  isActive: true,
  boundAt: new Date(),
  lastChangeAt: new Date(),
};

const validBindInput = {
  deviceFingerprint: 'fp-abc123',
  deviceName: 'iPhone 15',
  platform: DevicePlatform.IOS,
};

describe('DevicesController', () => {
  let controller: DevicesController;
  let service: DevicesService;

  beforeEach(() => {
    service = new DevicesService(null as never);
    controller = new DevicesController(service);
  });

  // ─── POST bind ────────────────────────────────────────────────────────────────

  describe('bindDevice', () => {
    it('should return { data, error: null } on success', async () => {
      vi.spyOn(service, 'bindDevice').mockResolvedValue(mockDevice);

      const result = await controller.bindDevice(employeeUser, validBindInput);

      expect(service.bindDevice).toHaveBeenCalledWith(employeeUser.id, validBindInput);
      expect(result).toEqual({ data: mockDevice, error: null });
    });

    it('should use the correct user id from CurrentUser', async () => {
      vi.spyOn(service, 'bindDevice').mockResolvedValue(mockDevice);

      await controller.bindDevice(adminUser, validBindInput);

      expect(service.bindDevice).toHaveBeenCalledWith(adminUser.id, validBindInput);
    });

    it('ZodValidationPipe rejects missing required fields', () => {
      const pipe = new ZodValidationPipe(bindDeviceSchema);

      expect(() => pipe.transform({ deviceName: 'test' })).toThrow(BadRequestException);
    });

    it('ZodValidationPipe rejects invalid platform enum', () => {
      const pipe = new ZodValidationPipe(bindDeviceSchema);

      expect(() =>
        pipe.transform({ deviceFingerprint: 'fp', deviceName: 'name', platform: 'web' }),
      ).toThrow(BadRequestException);
    });
  });

  // ─── DELETE :id/unbind ────────────────────────────────────────────────────────

  describe('unbindDevice', () => {
    it('should allow admin to unbind any device', async () => {
      vi.spyOn(service, 'getActiveDevice').mockResolvedValue(null);
      vi.spyOn(service, 'getUserDevices').mockResolvedValue([]);
      vi.spyOn(service, 'unbindDevice').mockResolvedValue({ success: true });

      const result = await controller.unbindDevice('device-99', adminUser);

      expect(service.unbindDevice).toHaveBeenCalledWith('device-99', adminUser.id);
      expect(result).toEqual({ data: { success: true }, error: null });
    });

    it('should allow employee to unbind their own device', async () => {
      const ownDevice = { ...mockDevice, id: 'device-1', userId: employeeUser.id };
      vi.spyOn(service, 'getActiveDevice').mockResolvedValue(ownDevice);
      vi.spyOn(service, 'getUserDevices').mockResolvedValue([ownDevice]);
      vi.spyOn(service, 'unbindDevice').mockResolvedValue({ success: true });

      const result = await controller.unbindDevice('device-1', employeeUser);

      expect(service.unbindDevice).toHaveBeenCalledWith('device-1', employeeUser.id);
      expect(result).toEqual({ data: { success: true }, error: null });
    });

    it('should throw ForbiddenException when employee tries to unbind another user device', async () => {
      vi.spyOn(service, 'getActiveDevice').mockResolvedValue(null);
      vi.spyOn(service, 'getUserDevices').mockResolvedValue([]); // owns no devices
      vi.spyOn(service, 'unbindDevice').mockResolvedValue({ success: true });

      await expect(
        controller.unbindDevice('device-other', employeeUser),
      ).rejects.toThrow(ForbiddenException);

      expect(service.unbindDevice).not.toHaveBeenCalled();
    });
  });

  // ─── GET my ───────────────────────────────────────────────────────────────────

  describe('getMyDevices', () => {
    it('should return user devices wrapped in { data, error: null }', async () => {
      vi.spyOn(service, 'getUserDevices').mockResolvedValue([mockDevice]);

      const result = await controller.getMyDevices(employeeUser);

      expect(service.getUserDevices).toHaveBeenCalledWith(employeeUser.id);
      expect(result).toEqual({ data: [mockDevice], error: null });
    });

    it('should return empty array when user has no devices', async () => {
      vi.spyOn(service, 'getUserDevices').mockResolvedValue([]);

      const result = await controller.getMyDevices(employeeUser);

      expect(result).toEqual({ data: [], error: null });
    });
  });

  // ─── GET active ───────────────────────────────────────────────────────────────

  describe('getActiveDevice', () => {
    it('should return active device wrapped in { data, error: null }', async () => {
      vi.spyOn(service, 'getActiveDevice').mockResolvedValue(mockDevice);

      const result = await controller.getActiveDevice(employeeUser);

      expect(service.getActiveDevice).toHaveBeenCalledWith(employeeUser.id);
      expect(result).toEqual({ data: mockDevice, error: null });
    });

    it('should return null when there is no active device', async () => {
      vi.spyOn(service, 'getActiveDevice').mockResolvedValue(null);

      const result = await controller.getActiveDevice(employeeUser);

      expect(result).toEqual({ data: null, error: null });
    });
  });
});
