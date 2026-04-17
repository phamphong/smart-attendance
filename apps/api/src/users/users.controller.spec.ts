import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { UserRole, updateUserSchema } from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

// ─── Mock service module to avoid DB import side effects ─────────────────────
vi.mock('./users.service');

import { UsersController } from './users.controller';
import { UsersService } from './users.service';

// ─── Mock users ───────────────────────────────────────────────────────────────

const adminUser = { id: 'admin-1', role: UserRole.ADMIN, branchId: 'branch-1' };
const managerUser = { id: 'manager-1', role: UserRole.MANAGER, branchId: 'branch-1' };
const employeeUser = { id: 'emp-1', role: UserRole.EMPLOYEE, branchId: 'branch-1' };

const mockUser = {
  id: 'user-1',
  name: 'Alice',
  email: 'alice@test.com',
  role: UserRole.EMPLOYEE,
  branchId: 'branch-1',
  status: 'active',
};

const mockPaginated = {
  data: [mockUser],
  meta: { nextCursor: null, total: 1 },
};

describe('UsersController', () => {
  let controller: UsersController;
  let service: UsersService;

  beforeEach(() => {
    service = new UsersService(null as never);
    controller = new UsersController(service);
  });

  // ─── GET / ────────────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('should allow admin to list all users with default params', async () => {
      vi.spyOn(service, 'findAll').mockResolvedValue(mockPaginated);

      const result = await controller.findAll(adminUser);

      expect(service.findAll).toHaveBeenCalledWith({
        branchId: undefined,
        role: undefined,
        status: undefined,
        cursor: undefined,
        limit: 20,
      });
      expect(result).toEqual({ data: mockPaginated.data, meta: mockPaginated.meta, error: null });
    });

    it('should enforce manager to see only their own branch users (override branchId query)', async () => {
      vi.spyOn(service, 'findAll').mockResolvedValue(mockPaginated);

      // Manager passes a different branchId, but it should be overridden with their own
      await controller.findAll(managerUser, 'branch-other');

      expect(service.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ branchId: managerUser.branchId }),
      );
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(controller.findAll(employeeUser)).rejects.toThrow(ForbiddenException);
    });

    it('should parse limit and forward all query params for admin', async () => {
      vi.spyOn(service, 'findAll').mockResolvedValue(mockPaginated);

      await controller.findAll(adminUser, 'branch-1', UserRole.EMPLOYEE, 'active', 'cur-1', '10');

      expect(service.findAll).toHaveBeenCalledWith({
        branchId: 'branch-1',
        role: UserRole.EMPLOYEE,
        status: 'active',
        cursor: 'cur-1',
        limit: 10,
      });
    });
  });

  // ─── GET /:id ─────────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('should allow admin to view any user', async () => {
      vi.spyOn(service, 'findById').mockResolvedValue(mockUser);

      const result = await controller.findById(adminUser, 'user-1');

      expect(service.findById).toHaveBeenCalledWith('user-1');
      expect(result).toEqual({ data: mockUser, meta: null, error: null });
    });

    it('should allow manager to view a user in their own branch', async () => {
      vi.spyOn(service, 'findById').mockResolvedValue(mockUser); // branchId: 'branch-1' matches manager

      const result = await controller.findById(managerUser, 'user-1');

      expect(result).toEqual({ data: mockUser, meta: null, error: null });
    });

    it('should throw NotFoundException when manager tries to view user from another branch', async () => {
      const userOtherBranch = { ...mockUser, branchId: 'branch-other' };
      vi.spyOn(service, 'findById').mockResolvedValue(userOtherBranch);

      await expect(controller.findById(managerUser, 'user-1')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(controller.findById(employeeUser, 'user-1')).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── PATCH /:id ───────────────────────────────────────────────────────────────

  describe('update', () => {
    it('should allow admin to update a user', async () => {
      const updatedUser = { ...mockUser, name: 'Alice Updated' };
      vi.spyOn(service, 'update').mockResolvedValue(updatedUser);

      const result = await controller.update(adminUser, 'user-1', { name: 'Alice Updated' });

      expect(service.update).toHaveBeenCalledWith('user-1', { name: 'Alice Updated' });
      expect(result).toEqual({ data: updatedUser, meta: null, error: null });
    });

    it('should throw ForbiddenException for manager role', async () => {
      await expect(
        controller.update(managerUser, 'user-1', { name: 'x' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(
        controller.update(employeeUser, 'user-1', { name: 'x' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('ZodValidationPipe rejects invalid role enum', () => {
      const pipe = new ZodValidationPipe(updateUserSchema);

      expect(() => pipe.transform({ role: 'superadmin' })).toThrow(BadRequestException);
    });

    it('ZodValidationPipe rejects invalid status value', () => {
      const pipe = new ZodValidationPipe(updateUserSchema);

      expect(() => pipe.transform({ status: 'suspended' })).toThrow(BadRequestException);
    });

    it('should throw BadRequestException when admin provides invalid role', async () => {
      await expect(
        controller.update(adminUser, 'user-1', { role: 'superadmin' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when admin provides invalid status', async () => {
      await expect(
        controller.update(adminUser, 'user-1', { status: 'suspended' }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
