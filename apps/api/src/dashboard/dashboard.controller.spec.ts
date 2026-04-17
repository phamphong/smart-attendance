import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { UserRole, DashboardBreakpoint } from '@smart-attendance/shared';

// ─── Mock service module to avoid DB import side effects ─────────────────────
vi.mock('./dashboard.service');

import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

// ─── Mock users ───────────────────────────────────────────────────────────────

const adminUser = { id: 'admin-1', role: UserRole.ADMIN, branchId: 'branch-1' };
const managerUser = { id: 'manager-1', role: UserRole.MANAGER, branchId: 'branch-1' };
const employeeUser = { id: 'emp-1', role: UserRole.EMPLOYEE, branchId: 'branch-1' };

const mockTodaySummary = {
  present: 20,
  absent: 5,
  late: 3,
  onLeave: 2,
  totalExpected: 30,
};

const mockTrend = [
  { date: '2026-04-15', present: 20, absent: 5, late: 3 },
  { date: '2026-04-14', present: 22, absent: 3, late: 2 },
];

const mockBranchComparison = [
  { branchId: 'branch-1', branchName: 'Main', attendanceRate: 0.9 },
  { branchId: 'branch-2', branchName: 'Downtown', attendanceRate: 0.85 },
];

const mockTopBranches = [
  { branchId: 'branch-1', branchName: 'Main', score: 100 },
  { branchId: 'branch-2', branchName: 'Downtown', score: 95 },
];

const mockLayout = { breakpoint: DashboardBreakpoint.LG, layoutData: { widgets: [] } };

describe('DashboardController', () => {
  let controller: DashboardController;
  let service: DashboardService;

  beforeEach(() => {
    service = new DashboardService(null as never);
    controller = new DashboardController(service);
  });

  // ─── GET today-summary ────────────────────────────────────────────────────────

  describe('getTodaySummary', () => {
    it('should allow admin to get today summary without branchId', async () => {
      vi.spyOn(service, 'getTodaySummary').mockResolvedValue(mockTodaySummary);

      const result = await controller.getTodaySummary(adminUser);

      expect(service.getTodaySummary).toHaveBeenCalledWith(undefined);
      expect(result).toEqual({ data: mockTodaySummary, meta: null, error: null });
    });

    it('should allow admin to get today summary with a specific branchId', async () => {
      vi.spyOn(service, 'getTodaySummary').mockResolvedValue(mockTodaySummary);

      const result = await controller.getTodaySummary(adminUser, 'branch-2');

      expect(service.getTodaySummary).toHaveBeenCalledWith('branch-2');
      expect(result).toEqual({ data: mockTodaySummary, meta: null, error: null });
    });

    it('should allow manager to get today summary for own branch (no branchId in query)', async () => {
      vi.spyOn(service, 'getTodaySummary').mockResolvedValue(mockTodaySummary);

      const result = await controller.getTodaySummary(managerUser);

      expect(service.getTodaySummary).toHaveBeenCalledWith(managerUser.branchId);
      expect(result).toEqual({ data: mockTodaySummary, meta: null, error: null });
    });

    it('should allow manager to get today summary when branchId matches own branch', async () => {
      vi.spyOn(service, 'getTodaySummary').mockResolvedValue(mockTodaySummary);

      const result = await controller.getTodaySummary(managerUser, 'branch-1');

      expect(result).toEqual({ data: mockTodaySummary, meta: null, error: null });
    });

    it('should throw ForbiddenException when manager queries another branch', async () => {
      await expect(
        controller.getTodaySummary(managerUser, 'branch-other'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(
        controller.getTodaySummary(employeeUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── GET trend ────────────────────────────────────────────────────────────────

  describe('getTrend', () => {
    it('should allow admin to get trend without branchId', async () => {
      vi.spyOn(service, 'getTrend').mockResolvedValue(mockTrend);

      const result = await controller.getTrend(adminUser);

      expect(service.getTrend).toHaveBeenCalledWith(undefined, 'week');
      expect(result).toEqual({ data: mockTrend, meta: null, error: null });
    });

    it('should allow admin to get trend with period=month', async () => {
      vi.spyOn(service, 'getTrend').mockResolvedValue(mockTrend);

      await controller.getTrend(adminUser, 'branch-1', 'month');

      expect(service.getTrend).toHaveBeenCalledWith('branch-1', 'month');
    });

    it('should allow manager to get trend for own branch', async () => {
      vi.spyOn(service, 'getTrend').mockResolvedValue(mockTrend);

      const result = await controller.getTrend(managerUser);

      expect(service.getTrend).toHaveBeenCalledWith(managerUser.branchId, 'week');
      expect(result).toEqual({ data: mockTrend, meta: null, error: null });
    });

    it('should throw ForbiddenException when manager queries another branch trend', async () => {
      await expect(
        controller.getTrend(managerUser, 'branch-other'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(
        controller.getTrend(employeeUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── GET branch-comparison ────────────────────────────────────────────────────

  describe('getBranchComparison', () => {
    it('should allow admin to get branch comparison', async () => {
      vi.spyOn(service, 'getBranchComparison').mockResolvedValue(mockBranchComparison);

      const result = await controller.getBranchComparison(adminUser);

      expect(service.getBranchComparison).toHaveBeenCalled();
      expect(result).toEqual({ data: mockBranchComparison, meta: null, error: null });
    });

    it('should throw ForbiddenException for manager', async () => {
      await expect(
        controller.getBranchComparison(managerUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.getBranchComparison(employeeUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── GET top-branches ─────────────────────────────────────────────────────────

  describe('getTopBranches', () => {
    it('should allow admin to get top branches with default limit', async () => {
      vi.spyOn(service, 'getTopBranches').mockResolvedValue(mockTopBranches);

      const result = await controller.getTopBranches(adminUser);

      expect(service.getTopBranches).toHaveBeenCalledWith(10);
      expect(result).toEqual({ data: mockTopBranches, meta: null, error: null });
    });

    it('should parse and forward a custom limit', async () => {
      vi.spyOn(service, 'getTopBranches').mockResolvedValue(mockTopBranches);

      await controller.getTopBranches(adminUser, '5');

      expect(service.getTopBranches).toHaveBeenCalledWith(5);
    });

    it('should throw ForbiddenException for manager', async () => {
      await expect(
        controller.getTopBranches(managerUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.getTopBranches(employeeUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── GET layout ──────────────────────────────────────────────────────────────

  describe('getLayout', () => {
    it('should return layout for current user with default breakpoint', async () => {
      vi.spyOn(service, 'getLayout').mockResolvedValue(mockLayout);

      const result = await controller.getLayout(adminUser);

      expect(service.getLayout).toHaveBeenCalledWith(adminUser.id, DashboardBreakpoint.LG);
      expect(result).toEqual({ data: mockLayout, meta: null, error: null });
    });

    it('should pass custom breakpoint to service', async () => {
      vi.spyOn(service, 'getLayout').mockResolvedValue(mockLayout);

      await controller.getLayout(adminUser, DashboardBreakpoint.SM);

      expect(service.getLayout).toHaveBeenCalledWith(adminUser.id, DashboardBreakpoint.SM);
    });
  });

  // ─── PUT layout ──────────────────────────────────────────────────────────────

  describe('saveLayout', () => {
    it('should save layout and return the saved record', async () => {
      vi.spyOn(service, 'saveLayout').mockResolvedValue(mockLayout);

      const body = { breakpoint: DashboardBreakpoint.LG, layoutData: { widgets: [] } };
      const result = await controller.saveLayout(adminUser, body);

      expect(service.saveLayout).toHaveBeenCalledWith(adminUser.id, DashboardBreakpoint.LG, { widgets: [] });
      expect(result).toEqual({ data: mockLayout, meta: null, error: null });
    });
  });
});
