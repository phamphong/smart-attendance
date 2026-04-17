import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  UserRole,
  ReportFormat,
  ReportStatus,
  ReportPeriodType,
} from '@smart-attendance/shared';

// ─── Mock service modules to avoid DB import side effects ─────────────────────
vi.mock('./reports.service');
vi.mock('./report-schedule.service');

import { ReportsController, ReportSchedulesController } from './reports.controller';
import { ReportsService } from './reports.service';
import { ReportScheduleService } from './report-schedule.service';

// ─── Mock users ───────────────────────────────────────────────────────────────

const adminUser = { id: 'admin-1', role: UserRole.ADMIN, branchId: 'branch-1' };
const managerUser = { id: 'manager-1', role: UserRole.MANAGER, branchId: 'branch-1' };
const employeeUser = { id: 'emp-1', role: UserRole.EMPLOYEE, branchId: 'branch-1' };

const mockReportData = {
  format: ReportFormat.XLSX,
  url: 'https://example.com/report.xlsx',
  generatedAt: new Date(),
};

const mockHistoryRecord = {
  id: 'hist-1',
  startDate: '2026-04-01',
  endDate: '2026-04-30',
  format: ReportFormat.XLSX,
  status: ReportStatus.SUCCESS,
  url: 'https://example.com/report.xlsx',
  createdAt: new Date(),
};

const mockHistoryPage = {
  data: [mockHistoryRecord],
  meta: { nextCursor: null, total: 1 },
};

const mockSchedule = {
  id: 'sched-1',
  name: 'Monthly Report',
  periodType: ReportPeriodType.MONTHLY,
  format: ReportFormat.XLSX,
  recipients: ['admin@example.com'],
  isActive: true,
  createdBy: 'admin-1',
  createdAt: new Date(),
};

const mockSchedulesPage = {
  data: [mockSchedule],
  meta: { nextCursor: null, total: 1 },
};

const validGenerateInput = {
  startDate: '2026-04-01',
  endDate: '2026-04-30',
  format: ReportFormat.XLSX,
};

const validCreateScheduleInput = {
  name: 'Monthly Report',
  periodType: ReportPeriodType.MONTHLY,
  cutoffConfig: { time: '08:00' },
  format: ReportFormat.XLSX,
  recipients: ['admin@example.com'],
};

// ─── ReportsController ────────────────────────────────────────────────────────

describe('ReportsController', () => {
  let controller: ReportsController;
  let reportsService: ReportsService;
  let scheduleService: ReportScheduleService;

  beforeEach(() => {
    reportsService = new ReportsService(null as never, null as never);
    scheduleService = new ReportScheduleService(null as never);
    controller = new ReportsController(reportsService, scheduleService);
  });

  // ─── POST generate ──────────────────────────────────────────────────────────

  describe('generateReport', () => {
    it('should allow admin to generate a report', async () => {
      vi.spyOn(reportsService, 'generateReport').mockResolvedValue(mockReportData);

      const result = await controller.generateReport(adminUser, validGenerateInput);

      expect(reportsService.generateReport).toHaveBeenCalledWith({
        startDate: validGenerateInput.startDate,
        endDate: validGenerateInput.endDate,
        branchId: undefined,
        format: validGenerateInput.format,
      });
      expect(result).toEqual({ data: mockReportData, meta: null, error: null });
    });

    it('should allow manager to generate a report', async () => {
      vi.spyOn(reportsService, 'generateReport').mockResolvedValue(mockReportData);

      const result = await controller.generateReport(managerUser, validGenerateInput);

      expect(result).toEqual({ data: mockReportData, meta: null, error: null });
    });

    it('should throw ForbiddenException for employee role', async () => {
      await expect(
        controller.generateReport(employeeUser, validGenerateInput),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should pass branchId when provided', async () => {
      vi.spyOn(reportsService, 'generateReport').mockResolvedValue(mockReportData);

      const inputWithBranch = { ...validGenerateInput, branchId: 'branch-1' };
      await controller.generateReport(adminUser, inputWithBranch);

      expect(reportsService.generateReport).toHaveBeenCalledWith(
        expect.objectContaining({ branchId: 'branch-1' }),
      );
    });
  });

  // ─── GET history ────────────────────────────────────────────────────────────

  describe('getHistory', () => {
    it('should allow admin to get report history', async () => {
      vi.spyOn(reportsService, 'getHistory').mockResolvedValue(mockHistoryPage);

      const result = await controller.getHistory(adminUser);

      expect(reportsService.getHistory).toHaveBeenCalledWith({ cursor: undefined, limit: 20 });
      expect(result).toEqual({ data: mockHistoryPage.data, meta: mockHistoryPage.meta, error: null });
    });

    it('should allow manager to get report history', async () => {
      vi.spyOn(reportsService, 'getHistory').mockResolvedValue(mockHistoryPage);

      const result = await controller.getHistory(managerUser);

      expect(result).toEqual({ data: mockHistoryPage.data, meta: mockHistoryPage.meta, error: null });
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.getHistory(employeeUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should pass cursor and parsed limit', async () => {
      vi.spyOn(reportsService, 'getHistory').mockResolvedValue(mockHistoryPage);

      await controller.getHistory(adminUser, 'cursor-abc', '10');

      expect(reportsService.getHistory).toHaveBeenCalledWith({ cursor: 'cursor-abc', limit: 10 });
    });
  });

  // ─── GET history/:id ────────────────────────────────────────────────────────

  describe('getHistoryById', () => {
    it('should return a history record by id', async () => {
      vi.spyOn(reportsService, 'getHistoryById').mockResolvedValue(mockHistoryRecord);

      const result = await controller.getHistoryById(adminUser, 'hist-1');

      expect(reportsService.getHistoryById).toHaveBeenCalledWith('hist-1');
      expect(result).toEqual({ data: mockHistoryRecord, meta: null, error: null });
    });

    it('should throw NotFoundException when record does not exist', async () => {
      vi.spyOn(reportsService, 'getHistoryById').mockResolvedValue(null);

      await expect(
        controller.getHistoryById(adminUser, 'nonexistent'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.getHistoryById(employeeUser, 'hist-1'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});

// ─── ReportSchedulesController ────────────────────────────────────────────────

describe('ReportSchedulesController', () => {
  let controller: ReportSchedulesController;
  let scheduleService: ReportScheduleService;

  beforeEach(() => {
    scheduleService = new ReportScheduleService(null as never);
    controller = new ReportSchedulesController(scheduleService);
  });

  // ─── POST / ────────────────────────────────────────────────────────────────

  describe('create', () => {
    it('should allow admin to create a report schedule', async () => {
      vi.spyOn(scheduleService, 'create').mockResolvedValue(mockSchedule);

      const result = await controller.create(adminUser, validCreateScheduleInput);

      expect(scheduleService.create).toHaveBeenCalledWith(validCreateScheduleInput, adminUser.id);
      expect(result).toEqual({ data: mockSchedule, meta: null, error: null });
    });

    it('should throw ForbiddenException for manager', async () => {
      await expect(
        controller.create(managerUser, validCreateScheduleInput),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.create(employeeUser, validCreateScheduleInput),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── GET / ────────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('should allow admin to list schedules', async () => {
      vi.spyOn(scheduleService, 'findAll').mockResolvedValue(mockSchedulesPage);

      const result = await controller.findAll(adminUser);

      expect(scheduleService.findAll).toHaveBeenCalledWith({
        branchId: undefined,
        isActive: undefined,
        cursor: undefined,
        limit: 20,
      });
      expect(result).toEqual({ data: mockSchedulesPage.data, meta: mockSchedulesPage.meta, error: null });
    });

    it('should allow manager to list schedules', async () => {
      vi.spyOn(scheduleService, 'findAll').mockResolvedValue(mockSchedulesPage);

      const result = await controller.findAll(managerUser);

      expect(result).toEqual({ data: mockSchedulesPage.data, meta: mockSchedulesPage.meta, error: null });
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.findAll(employeeUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should pass filters and parse isActive/limit', async () => {
      vi.spyOn(scheduleService, 'findAll').mockResolvedValue(mockSchedulesPage);

      await controller.findAll(adminUser, 'branch-1', 'true', 'cursor-abc', '5');

      expect(scheduleService.findAll).toHaveBeenCalledWith({
        branchId: 'branch-1',
        isActive: true,
        cursor: 'cursor-abc',
        limit: 5,
      });
    });
  });

  // ─── GET :id ──────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('should return a schedule by id', async () => {
      vi.spyOn(scheduleService, 'findById').mockResolvedValue(mockSchedule);

      const result = await controller.findById(adminUser, 'sched-1');

      expect(scheduleService.findById).toHaveBeenCalledWith('sched-1');
      expect(result).toEqual({ data: mockSchedule, meta: null, error: null });
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.findById(employeeUser, 'sched-1'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── PATCH :id ────────────────────────────────────────────────────────────

  describe('update', () => {
    it('should allow admin to update a schedule', async () => {
      const updated = { ...mockSchedule, name: 'Updated Report' };
      vi.spyOn(scheduleService, 'update').mockResolvedValue(updated);

      const result = await controller.update(adminUser, 'sched-1', { name: 'Updated Report' });

      expect(result).toEqual({ data: updated, meta: null, error: null });
    });

    it('should throw ForbiddenException for manager', async () => {
      await expect(
        controller.update(managerUser, 'sched-1', { name: 'Attempt' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.update(employeeUser, 'sched-1', { name: 'Attempt' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── DELETE :id ───────────────────────────────────────────────────────────

  describe('delete', () => {
    it('should allow admin to delete a schedule', async () => {
      vi.spyOn(scheduleService, 'delete').mockResolvedValue(mockSchedule);

      const result = await controller.delete(adminUser, 'sched-1');

      expect(scheduleService.delete).toHaveBeenCalledWith('sched-1');
      expect(result).toEqual({ data: mockSchedule, meta: null, error: null });
    });

    it('should throw ForbiddenException for manager', async () => {
      await expect(
        controller.delete(managerUser, 'sched-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.delete(employeeUser, 'sched-1'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
