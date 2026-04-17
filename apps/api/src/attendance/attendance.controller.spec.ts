import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  UserRole,
  CheckMethod,
  AttendanceStatus,
  checkInSchema,
  checkOutSchema,
  manualAttendanceSchema,
} from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

// ─── Mock service module to avoid DB import side effects ─────────────────────
vi.mock('./attendance.service');

import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';

// ─── Mock users ───────────────────────────────────────────────────────────────

const adminUser = { id: 'admin-1', role: UserRole.ADMIN, branchId: 'branch-1' };
const managerUser = { id: 'manager-1', role: UserRole.MANAGER, branchId: 'branch-1' };
const employeeUser = { id: 'emp-1', role: UserRole.EMPLOYEE, branchId: 'branch-1' };

const mockRecord = {
  id: 'att-1',
  userId: 'emp-1',
  branchId: 'branch-1',
  date: '2026-04-15',
  checkInTime: new Date(),
  checkOutTime: null,
  status: AttendanceStatus.ON_TIME,
};

const validCheckInInput = {
  branchId: 'branch-1',
  method: CheckMethod.WIFI,
  deviceFingerprint: 'fp-abc123',
  wifiSsid: 'OfficeWifi',
};

const validCheckOutInput = {
  method: CheckMethod.WIFI,
  deviceFingerprint: 'fp-abc123',
  wifiSsid: 'OfficeWifi',
};

const validManualInput = {
  date: '2026-04-15',
  checkInTime: '09:00',
  checkOutTime: '18:00',
  reason: 'Forgot to check in',
};

const mockPaginatedResult = {
  records: [mockRecord],
  meta: { nextCursor: null, total: 1 },
};

describe('AttendanceController', () => {
  let controller: AttendanceController;
  let service: AttendanceService;

  beforeEach(() => {
    service = new AttendanceService(null as never);
    controller = new AttendanceController(service);
  });

  // ─── POST check-in ────────────────────────────────────────────────────────────

  describe('checkIn', () => {
    it('should call service with user id and body, return { data, meta, error: null }', async () => {
      vi.spyOn(service, 'checkIn').mockResolvedValue(mockRecord);

      const result = await controller.checkIn(employeeUser, validCheckInInput);

      expect(service.checkIn).toHaveBeenCalledWith(employeeUser.id, validCheckInInput);
      expect(result).toEqual({ data: mockRecord, meta: null, error: null });
    });

    it('ZodValidationPipe rejects missing branchId', () => {
      const pipe = new ZodValidationPipe(checkInSchema);

      expect(() =>
        pipe.transform({ method: CheckMethod.WIFI, deviceFingerprint: 'fp' }),
      ).toThrow(BadRequestException);
    });

    it('ZodValidationPipe rejects invalid method enum', () => {
      const pipe = new ZodValidationPipe(checkInSchema);

      expect(() =>
        pipe.transform({ branchId: 'b1', method: 'manual', deviceFingerprint: 'fp' }),
      ).toThrow(BadRequestException);
    });
  });

  // ─── POST check-out ───────────────────────────────────────────────────────────

  describe('checkOut', () => {
    it('should call service with user id and body, return { data, meta, error: null }', async () => {
      const updatedRecord = { ...mockRecord, checkOutTime: new Date() };
      vi.spyOn(service, 'checkOut').mockResolvedValue(updatedRecord);

      const result = await controller.checkOut(employeeUser, validCheckOutInput);

      expect(service.checkOut).toHaveBeenCalledWith(employeeUser.id, validCheckOutInput);
      expect(result).toEqual({ data: updatedRecord, meta: null, error: null });
    });

    it('ZodValidationPipe rejects missing deviceFingerprint', () => {
      const pipe = new ZodValidationPipe(checkOutSchema);

      expect(() => pipe.transform({ method: CheckMethod.WIFI })).toThrow(BadRequestException);
    });
  });

  // ─── POST manual ─────────────────────────────────────────────────────────────

  describe('createManualRecord', () => {
    it('should call createManualRecord on service with correct args', async () => {
      vi.spyOn(service, 'createManualRecord').mockResolvedValue(mockRecord);

      const result = await controller.createManualRecord(employeeUser, validManualInput);

      expect(service.createManualRecord).toHaveBeenCalledWith(employeeUser.id, validManualInput);
      expect(result).toEqual({ data: mockRecord, meta: null, error: null });
    });

    it('ZodValidationPipe rejects invalid date format', () => {
      const pipe = new ZodValidationPipe(manualAttendanceSchema);

      expect(() =>
        pipe.transform({
          date: '15-04-2026', // wrong format
          checkInTime: '09:00',
          checkOutTime: '18:00',
          reason: 'test',
        }),
      ).toThrow(BadRequestException);
    });

    it('ZodValidationPipe rejects invalid time format', () => {
      const pipe = new ZodValidationPipe(manualAttendanceSchema);

      expect(() =>
        pipe.transform({
          date: '2026-04-15',
          checkInTime: '9am',
          checkOutTime: '6pm',
          reason: 'test',
        }),
      ).toThrow(BadRequestException);
    });
  });

  // ─── GET today ────────────────────────────────────────────────────────────────

  describe('getTodayRecord', () => {
    it("should return today's attendance record", async () => {
      vi.spyOn(service, 'getTodayRecord').mockResolvedValue(mockRecord);

      const result = await controller.getTodayRecord(employeeUser);

      expect(service.getTodayRecord).toHaveBeenCalledWith(employeeUser.id);
      expect(result).toEqual({ data: mockRecord, meta: null, error: null });
    });

    it('should return null when no record today', async () => {
      vi.spyOn(service, 'getTodayRecord').mockResolvedValue(null);

      const result = await controller.getTodayRecord(employeeUser);

      expect(result).toEqual({ data: null, meta: null, error: null });
    });
  });

  // ─── GET me ───────────────────────────────────────────────────────────────────

  describe('getMyHistory', () => {
    it('should return paginated records for current user with defaults', async () => {
      vi.spyOn(service, 'getByUser').mockResolvedValue(mockPaginatedResult);

      const result = await controller.getMyHistory(employeeUser);

      expect(service.getByUser).toHaveBeenCalledWith(employeeUser.id, {
        startDate: undefined,
        endDate: undefined,
        cursor: undefined,
        limit: 20,
      });
      expect(result).toEqual({
        data: mockPaginatedResult.records,
        meta: mockPaginatedResult.meta,
        error: null,
      });
    });

    it('should pass through query params and parse limit', async () => {
      vi.spyOn(service, 'getByUser').mockResolvedValue(mockPaginatedResult);

      await controller.getMyHistory(employeeUser, '2026-04-01', '2026-04-15', 'cur-1', '5');

      expect(service.getByUser).toHaveBeenCalledWith(employeeUser.id, {
        startDate: '2026-04-01',
        endDate: '2026-04-15',
        cursor: 'cur-1',
        limit: 5,
      });
    });
  });

  // ─── GET branch/:branchId ─────────────────────────────────────────────────────

  describe('getByBranch', () => {
    it('should allow admin to view any branch attendance', async () => {
      vi.spyOn(service, 'getByBranch').mockResolvedValue(mockPaginatedResult);

      const result = await controller.getByBranch(adminUser, 'branch-other');

      expect(service.getByBranch).toHaveBeenCalledWith('branch-other', expect.any(Object));
      expect(result).toEqual({
        data: mockPaginatedResult.records,
        meta: mockPaginatedResult.meta,
        error: null,
      });
    });

    it("should allow manager to view their own branch's attendance", async () => {
      vi.spyOn(service, 'getByBranch').mockResolvedValue(mockPaginatedResult);

      const result = await controller.getByBranch(managerUser, 'branch-1');

      expect(service.getByBranch).toHaveBeenCalledWith('branch-1', expect.any(Object));
      expect(result).toEqual({
        data: mockPaginatedResult.records,
        meta: mockPaginatedResult.meta,
        error: null,
      });
    });

    it("should throw ForbiddenException when manager tries to view another branch's attendance", async () => {
      await expect(
        controller.getByBranch(managerUser, 'branch-other'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(
        controller.getByBranch(employeeUser, 'branch-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should parse limit and pass date filters', async () => {
      vi.spyOn(service, 'getByBranch').mockResolvedValue(mockPaginatedResult);

      await controller.getByBranch(adminUser, 'branch-1', '2026-04-01', '2026-04-15', 'cur-1', '10');

      expect(service.getByBranch).toHaveBeenCalledWith('branch-1', {
        startDate: '2026-04-01',
        endDate: '2026-04-15',
        cursor: 'cur-1',
        limit: 10,
      });
    });
  });
});
