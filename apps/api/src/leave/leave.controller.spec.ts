import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  UserRole,
  LeaveType,
  LeaveStatus,
  createLeaveSchema,
} from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

// ─── Mock service module to avoid DB import side effects ─────────────────────
vi.mock('./leave.service');

import { LeaveController } from './leave.controller';
import { LeaveService } from './leave.service';

// ─── Mock users ───────────────────────────────────────────────────────────────

const adminUser = { id: 'admin-1', role: UserRole.ADMIN, branchId: 'branch-1' };
const managerUser = { id: 'manager-1', role: UserRole.MANAGER, branchId: 'branch-1' };
const employeeUser = { id: 'emp-1', role: UserRole.EMPLOYEE, branchId: 'branch-1' };

const mockLeave = {
  id: 'leave-1',
  userId: 'emp-1',
  type: LeaveType.ANNUAL,
  startDate: '2026-04-20',
  endDate: '2026-04-22',
  status: LeaveStatus.PENDING,
  reason: 'Vacation',
  createdAt: new Date(),
};

const validCreateInput = {
  type: LeaveType.ANNUAL,
  startDate: '2026-04-20',
  endDate: '2026-04-22',
  reason: 'Vacation',
};

const mockPaginated = {
  data: [mockLeave],
  meta: { nextCursor: null, total: 1 },
};

const mockBalance = {
  annual: { total: 12, used: 2, remaining: 10 },
  sick: { total: 10, used: 0, remaining: 10 },
};

describe('LeaveController', () => {
  let controller: LeaveController;
  let service: LeaveService;

  beforeEach(() => {
    service = new LeaveService(null as never);
    controller = new LeaveController(service);
  });

  // ─── POST / ───────────────────────────────────────────────────────────────────

  describe('create', () => {
    it('should allow employee to create a leave request', async () => {
      vi.spyOn(service, 'create').mockResolvedValue(mockLeave);

      const result = await controller.create(employeeUser, validCreateInput);

      expect(service.create).toHaveBeenCalledWith(employeeUser.id, validCreateInput);
      expect(result).toEqual({ data: mockLeave, meta: null, error: null });
    });

    it('should allow admin to create a leave request', async () => {
      vi.spyOn(service, 'create').mockResolvedValue(mockLeave);

      await controller.create(adminUser, validCreateInput);

      expect(service.create).toHaveBeenCalledWith(adminUser.id, validCreateInput);
    });

    it('should allow manager to create a leave request', async () => {
      vi.spyOn(service, 'create').mockResolvedValue(mockLeave);

      await controller.create(managerUser, validCreateInput);

      expect(service.create).toHaveBeenCalledWith(managerUser.id, validCreateInput);
    });

    it('ZodValidationPipe rejects missing type', () => {
      const pipe = new ZodValidationPipe(createLeaveSchema);

      expect(() =>
        pipe.transform({ startDate: '2026-04-20', endDate: '2026-04-22' }),
      ).toThrow(BadRequestException);
    });

    it('ZodValidationPipe rejects invalid date format', () => {
      const pipe = new ZodValidationPipe(createLeaveSchema);

      expect(() =>
        pipe.transform({ type: LeaveType.ANNUAL, startDate: 'April 20', endDate: '2026-04-22' }),
      ).toThrow(BadRequestException);
    });

    it('ZodValidationPipe rejects startDate after endDate', () => {
      const pipe = new ZodValidationPipe(createLeaveSchema);

      expect(() =>
        pipe.transform({ type: LeaveType.ANNUAL, startDate: '2026-04-22', endDate: '2026-04-20' }),
      ).toThrow(BadRequestException);
    });
  });

  // ─── GET me ───────────────────────────────────────────────────────────────────

  describe('getMyLeaves', () => {
    it('should return own leaves paginated with defaults', async () => {
      vi.spyOn(service, 'findByUser').mockResolvedValue(mockPaginated);

      const result = await controller.getMyLeaves(employeeUser);

      expect(service.findByUser).toHaveBeenCalledWith(employeeUser.id, {
        status: undefined,
        cursor: undefined,
        limit: 20,
      });
      expect(result).toEqual({
        data: mockPaginated.data,
        meta: mockPaginated.meta,
        error: null,
      });
    });

    it('should pass status filter and parse limit', async () => {
      vi.spyOn(service, 'findByUser').mockResolvedValue(mockPaginated);

      await controller.getMyLeaves(employeeUser, LeaveStatus.PENDING, 'cur-1', '5');

      expect(service.findByUser).toHaveBeenCalledWith(employeeUser.id, {
        status: LeaveStatus.PENDING,
        cursor: 'cur-1',
        limit: 5,
      });
    });
  });

  // ─── GET balance ─────────────────────────────────────────────────────────────

  describe('getBalance', () => {
    it('should return leave balance for current user', async () => {
      vi.spyOn(service, 'getBalance').mockResolvedValue(mockBalance);

      const result = await controller.getBalance(employeeUser);

      expect(service.getBalance).toHaveBeenCalledWith(
        employeeUser.id,
        new Date().getFullYear(),
      );
      expect(result).toEqual({ data: mockBalance, meta: null, error: null });
    });
  });

  // ─── GET branch/:branchId ─────────────────────────────────────────────────────

  describe('getByBranch', () => {
    it('should allow admin to view any branch leaves', async () => {
      vi.spyOn(service, 'findByBranch').mockResolvedValue(mockPaginated);

      const result = await controller.getByBranch(adminUser, 'branch-other');

      expect(service.findByBranch).toHaveBeenCalledWith('branch-other', expect.any(Object));
      expect(result).toEqual({
        data: mockPaginated.data,
        meta: mockPaginated.meta,
        error: null,
      });
    });

    it("should allow manager to view their own branch's leaves", async () => {
      vi.spyOn(service, 'findByBranch').mockResolvedValue(mockPaginated);

      const result = await controller.getByBranch(managerUser, 'branch-1');

      expect(service.findByBranch).toHaveBeenCalledWith('branch-1', expect.any(Object));
      expect(result).toEqual({
        data: mockPaginated.data,
        meta: mockPaginated.meta,
        error: null,
      });
    });

    it("should throw ForbiddenException when manager requests another branch's leaves", async () => {
      await expect(
        controller.getByBranch(managerUser, 'branch-other'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(
        controller.getByBranch(employeeUser, 'branch-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should pass query params and parse limit', async () => {
      vi.spyOn(service, 'findByBranch').mockResolvedValue(mockPaginated);

      await controller.getByBranch(adminUser, 'branch-1', LeaveStatus.APPROVED, 'cur-1', '10');

      expect(service.findByBranch).toHaveBeenCalledWith('branch-1', {
        status: LeaveStatus.APPROVED,
        cursor: 'cur-1',
        limit: 10,
      });
    });
  });

  // ─── PATCH /:id/approve ───────────────────────────────────────────────────────

  describe('approve', () => {
    it('should allow admin to approve any leave', async () => {
      const approvedLeave = { ...mockLeave, status: LeaveStatus.APPROVED };
      vi.spyOn(service, 'approve').mockResolvedValue(approvedLeave);

      const result = await controller.approve(adminUser, 'leave-1');

      expect(service.approve).toHaveBeenCalledWith('leave-1', adminUser.id);
      expect(result).toEqual({ data: approvedLeave, meta: null, error: null });
    });

    it('should allow manager to approve a leave', async () => {
      const approvedLeave = { ...mockLeave, status: LeaveStatus.APPROVED };
      // assertCanManageLeave calls findById for manager role
      vi.spyOn(service, 'findById').mockResolvedValue(mockLeave);
      vi.spyOn(service, 'approve').mockResolvedValue(approvedLeave);

      const result = await controller.approve(managerUser, 'leave-1');

      expect(service.approve).toHaveBeenCalledWith('leave-1', managerUser.id);
      expect(result).toEqual({ data: approvedLeave, meta: null, error: null });
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(controller.approve(employeeUser, 'leave-1')).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── PATCH /:id/reject ────────────────────────────────────────────────────────

  describe('reject', () => {
    it('should allow admin to reject any leave', async () => {
      const rejectedLeave = { ...mockLeave, status: LeaveStatus.REJECTED };
      vi.spyOn(service, 'reject').mockResolvedValue(rejectedLeave);

      const result = await controller.reject(adminUser, 'leave-1');

      expect(service.reject).toHaveBeenCalledWith('leave-1', adminUser.id);
      expect(result).toEqual({ data: rejectedLeave, meta: null, error: null });
    });

    it('should allow manager to reject a leave', async () => {
      const rejectedLeave = { ...mockLeave, status: LeaveStatus.REJECTED };
      vi.spyOn(service, 'findById').mockResolvedValue(mockLeave);
      vi.spyOn(service, 'reject').mockResolvedValue(rejectedLeave);

      const result = await controller.reject(managerUser, 'leave-1');

      expect(service.reject).toHaveBeenCalledWith('leave-1', managerUser.id);
      expect(result).toEqual({ data: rejectedLeave, meta: null, error: null });
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(controller.reject(employeeUser, 'leave-1')).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── GET /:id ─────────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('should allow employee to view their own leave', async () => {
      vi.spyOn(service, 'findById').mockResolvedValue(mockLeave); // userId: 'emp-1' matches employeeUser.id

      const result = await controller.findById(employeeUser, 'leave-1');

      expect(service.findById).toHaveBeenCalledWith('leave-1');
      expect(result).toEqual({ data: mockLeave, meta: null, error: null });
    });

    it("should throw NotFoundException when employee tries to view another user's leave", async () => {
      const otherLeave = { ...mockLeave, userId: 'other-emp' };
      vi.spyOn(service, 'findById').mockResolvedValue(otherLeave);

      await expect(controller.findById(employeeUser, 'leave-1')).rejects.toThrow(NotFoundException);
    });

    it('should allow admin to view any leave', async () => {
      const otherLeave = { ...mockLeave, userId: 'some-other-user' };
      vi.spyOn(service, 'findById').mockResolvedValue(otherLeave);

      const result = await controller.findById(adminUser, 'leave-1');

      expect(result).toEqual({ data: otherLeave, meta: null, error: null });
    });

    it('should allow manager to view any leave', async () => {
      const otherLeave = { ...mockLeave, userId: 'some-other-user' };
      vi.spyOn(service, 'findById').mockResolvedValue(otherLeave);

      const result = await controller.findById(managerUser, 'leave-1');

      expect(result).toEqual({ data: otherLeave, meta: null, error: null });
    });
  });
});
