import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import {
  UserRole,
  SpecialDayType,
  SpecialDayScope,
  StreakMode,
} from '@smart-attendance/shared';

// ─── Mock service module to avoid DB import side effects ─────────────────────
vi.mock('./special-days.service');

import { SpecialDaysController } from './special-days.controller';
import { SpecialDaysService } from './special-days.service';

// ─── Mock users ───────────────────────────────────────────────────────────────

const adminUser = { id: 'admin-1', role: UserRole.ADMIN, branchId: 'branch-1' };
const managerUser = { id: 'manager-1', role: UserRole.MANAGER, branchId: 'branch-1' };
const employeeUser = { id: 'emp-1', role: UserRole.EMPLOYEE, branchId: 'branch-1' };

const mockSpecialDay = {
  id: 'sd-1',
  type: SpecialDayType.HOLIDAY,
  scope: SpecialDayScope.SYSTEM,
  date: '2026-04-15',
  title: 'National Holiday',
  description: null,
  branchId: null,
  createdBy: 'admin-1',
  createdAt: new Date(),
};

const validSystemInput = {
  type: SpecialDayType.HOLIDAY,
  scope: SpecialDayScope.SYSTEM,
  date: '2026-04-15',
  title: 'National Holiday',
};

const validBranchInput = {
  type: SpecialDayType.BRANCH_OFF,
  scope: SpecialDayScope.BRANCH,
  branchId: 'branch-1',
  date: '2026-04-20',
  title: 'Branch Closed',
};

describe('SpecialDaysController', () => {
  let controller: SpecialDaysController;
  let service: SpecialDaysService;

  beforeEach(() => {
    service = new SpecialDaysService(null as never);
    controller = new SpecialDaysController(service);
  });

  // ─── POST / ───────────────────────────────────────────────────────────────────

  describe('create', () => {
    it('should allow admin to create system-scoped special day', async () => {
      vi.spyOn(service, 'create').mockResolvedValue(mockSpecialDay);

      const result = await controller.create(adminUser, validSystemInput);

      expect(service.create).toHaveBeenCalledWith(validSystemInput, adminUser.id);
      expect(result).toEqual({ data: mockSpecialDay, meta: null, error: null });
    });

    it('should allow manager to create branch-scoped special day for own branch', async () => {
      const branchSpecialDay = { ...mockSpecialDay, scope: SpecialDayScope.BRANCH, branchId: 'branch-1' };
      vi.spyOn(service, 'create').mockResolvedValue(branchSpecialDay);

      const result = await controller.create(managerUser, validBranchInput);

      expect(service.create).toHaveBeenCalledWith(validBranchInput, managerUser.id);
      expect(result).toEqual({ data: branchSpecialDay, meta: null, error: null });
    });

    it('should throw ForbiddenException when manager tries to create system-scoped special day', async () => {
      await expect(
        controller.create(managerUser, validSystemInput),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when manager tries to create branch day for another branch', async () => {
      const otherBranchInput = { ...validBranchInput, branchId: 'branch-other' };

      await expect(
        controller.create(managerUser, otherBranchInput),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(
        controller.create(employeeUser, validSystemInput),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── GET / ───────────────────────────────────────────────────────────────────

  describe('findByDateRange', () => {
    it('should return special days for a date range', async () => {
      const days = [mockSpecialDay];
      vi.spyOn(service, 'findByDateRange').mockResolvedValue(days);

      const result = await controller.findByDateRange('2026-04-01', '2026-04-30');

      expect(service.findByDateRange).toHaveBeenCalledWith('2026-04-01', '2026-04-30', undefined);
      expect(result).toEqual({ data: days, meta: null, error: null });
    });

    it('should pass branchId filter when provided', async () => {
      vi.spyOn(service, 'findByDateRange').mockResolvedValue([]);

      await controller.findByDateRange('2026-04-01', '2026-04-30', 'branch-1');

      expect(service.findByDateRange).toHaveBeenCalledWith('2026-04-01', '2026-04-30', 'branch-1');
    });
  });

  // ─── GET :id ─────────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('should return a single special day by id', async () => {
      vi.spyOn(service, 'findById').mockResolvedValue(mockSpecialDay);

      const result = await controller.findById('sd-1');

      expect(service.findById).toHaveBeenCalledWith('sd-1');
      expect(result).toEqual({ data: mockSpecialDay, meta: null, error: null });
    });
  });

  // ─── PATCH :id ───────────────────────────────────────────────────────────────

  describe('update', () => {
    it('should allow admin to update any special day', async () => {
      const updated = { ...mockSpecialDay, title: 'Updated Holiday' };
      vi.spyOn(service, 'update').mockResolvedValue(updated);

      const result = await controller.update('sd-1', adminUser, { title: 'Updated Holiday' });

      expect(service.update).toHaveBeenCalledWith('sd-1', { title: 'Updated Holiday' });
      expect(result).toEqual({ data: updated, meta: null, error: null });
    });

    it('should allow manager to update branch-scoped day for own branch', async () => {
      const branchDay = { ...mockSpecialDay, scope: SpecialDayScope.BRANCH, branchId: 'branch-1' };
      vi.spyOn(service, 'findById').mockResolvedValue(branchDay);
      const updated = { ...branchDay, title: 'Updated Branch Day' };
      vi.spyOn(service, 'update').mockResolvedValue(updated);

      const result = await controller.update('sd-1', managerUser, { title: 'Updated Branch Day' });

      expect(result).toEqual({ data: updated, meta: null, error: null });
    });

    it('should throw ForbiddenException when manager tries to update system-scoped day', async () => {
      vi.spyOn(service, 'findById').mockResolvedValue(mockSpecialDay); // system scope

      await expect(
        controller.update('sd-1', managerUser, { title: 'Attempt' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when manager updates branch day of another branch', async () => {
      const otherBranchDay = { ...mockSpecialDay, scope: SpecialDayScope.BRANCH, branchId: 'branch-other' };
      vi.spyOn(service, 'findById').mockResolvedValue(otherBranchDay);

      await expect(
        controller.update('sd-1', managerUser, { title: 'Attempt' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(
        controller.update('sd-1', employeeUser, { title: 'Attempt' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── DELETE :id ──────────────────────────────────────────────────────────────

  describe('delete', () => {
    it('should allow admin to delete any special day', async () => {
      vi.spyOn(service, 'delete').mockResolvedValue(mockSpecialDay);

      const result = await controller.delete('sd-1', adminUser);

      expect(service.delete).toHaveBeenCalledWith('sd-1');
      expect(result).toEqual({ data: mockSpecialDay, meta: null, error: null });
    });

    it('should allow manager to delete branch-scoped day for own branch', async () => {
      const branchDay = { ...mockSpecialDay, scope: SpecialDayScope.BRANCH, branchId: 'branch-1' };
      vi.spyOn(service, 'findById').mockResolvedValue(branchDay);
      vi.spyOn(service, 'delete').mockResolvedValue(branchDay);

      const result = await controller.delete('sd-1', managerUser);

      expect(result).toEqual({ data: branchDay, meta: null, error: null });
    });

    it('should throw ForbiddenException when manager tries to delete system-scoped day', async () => {
      vi.spyOn(service, 'findById').mockResolvedValue(mockSpecialDay); // system scope

      await expect(
        controller.delete('sd-1', managerUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when manager deletes branch day of another branch', async () => {
      const otherBranchDay = { ...mockSpecialDay, scope: SpecialDayScope.BRANCH, branchId: 'branch-other' };
      vi.spyOn(service, 'findById').mockResolvedValue(otherBranchDay);

      await expect(
        controller.delete('sd-1', managerUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(
        controller.delete('sd-1', employeeUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
