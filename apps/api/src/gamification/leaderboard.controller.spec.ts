import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UserRole } from '@smart-attendance/shared';

// ─── Mock service modules to avoid DB import side effects ─────────────────────
vi.mock('./leaderboard.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./leaderboard.service')>();
  return {
    ...actual,
    LeaderboardService: vi.fn().mockImplementation(() => ({
      getBranchLeaderboard: vi.fn(),
      getSystemLeaderboard: vi.fn(),
      refreshAll: vi.fn(),
    })),
  };
});
vi.mock('./badges.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./badges.service')>();
  return {
    ...actual,
    BadgesService: vi.fn().mockImplementation(() => ({
      checkBadges: vi.fn(),
    })),
  };
});

import { LeaderboardController } from './leaderboard.controller';
import { LeaderboardService } from './leaderboard.service';
import { BadgesService } from './badges.service';

// ─── Mock users ───────────────────────────────────────────────────────────────

const adminUser = { id: 'admin-1', role: UserRole.ADMIN, branchId: 'branch-1' };
const managerUser = { id: 'manager-1', role: UserRole.MANAGER, branchId: 'branch-1' };
const employeeUser = { id: 'emp-1', role: UserRole.EMPLOYEE, branchId: 'branch-1' };

const mockRankings = [
  { userId: 'emp-1', name: 'Alice', score: 100, rank: 1 },
  { userId: 'emp-2', name: 'Bob', score: 90, rank: 2 },
];

const mockBadges = [
  { id: 'badge-1', name: 'Early Bird', description: 'On time for 7 days', awardedAt: new Date() },
];

describe('LeaderboardController', () => {
  let controller: LeaderboardController;
  let leaderboardService: LeaderboardService;
  let badgesService: BadgesService;

  beforeEach(() => {
    leaderboardService = new LeaderboardService(null as never, null as never);
    badgesService = new BadgesService(null as never, null as never);
    controller = new LeaderboardController(leaderboardService, badgesService);
  });

  // ─── GET leaderboard/branch/:branchId ─────────────────────────────────────

  describe('getBranchLeaderboard', () => {
    it('should allow employee to view their own branch leaderboard', async () => {
      vi.spyOn(leaderboardService, 'getBranchLeaderboard').mockResolvedValue(mockRankings);

      const result = await controller.getBranchLeaderboard('branch-1', employeeUser);

      expect(leaderboardService.getBranchLeaderboard).toHaveBeenCalledWith(
        'branch-1',
        expect.any(String),
      );
      expect(result).toMatchObject({ data: mockRankings, error: null });
      expect(result.meta).toHaveProperty('period');
    });

    it('should allow manager to view their own branch leaderboard', async () => {
      vi.spyOn(leaderboardService, 'getBranchLeaderboard').mockResolvedValue(mockRankings);

      const result = await controller.getBranchLeaderboard('branch-1', managerUser);

      expect(result).toMatchObject({ data: mockRankings, error: null });
    });

    it('should allow admin to view any branch leaderboard', async () => {
      vi.spyOn(leaderboardService, 'getBranchLeaderboard').mockResolvedValue(mockRankings);

      const result = await controller.getBranchLeaderboard('branch-other', adminUser);

      expect(leaderboardService.getBranchLeaderboard).toHaveBeenCalledWith(
        'branch-other',
        expect.any(String),
      );
      expect(result).toMatchObject({ data: mockRankings, error: null });
    });

    it('should throw ForbiddenException when employee tries to view another branch', async () => {
      await expect(
        controller.getBranchLeaderboard('branch-other', employeeUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when manager tries to view another branch', async () => {
      await expect(
        controller.getBranchLeaderboard('branch-other', managerUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should pass custom period query param to service', async () => {
      vi.spyOn(leaderboardService, 'getBranchLeaderboard').mockResolvedValue(mockRankings);

      const result = await controller.getBranchLeaderboard('branch-1', adminUser, '2026-03');

      expect(leaderboardService.getBranchLeaderboard).toHaveBeenCalledWith('branch-1', '2026-03');
      expect(result.meta).toEqual({ period: '2026-03' });
    });
  });

  // ─── GET leaderboard/system ───────────────────────────────────────────────

  describe('getSystemLeaderboard', () => {
    it('should allow admin to view the system leaderboard', async () => {
      vi.spyOn(leaderboardService, 'getSystemLeaderboard').mockResolvedValue(mockRankings);

      const result = await controller.getSystemLeaderboard(adminUser);

      expect(leaderboardService.getSystemLeaderboard).toHaveBeenCalledWith(expect.any(String));
      expect(result).toMatchObject({ data: mockRankings, error: null });
      expect(result.meta).toHaveProperty('period');
    });

    it('should throw ForbiddenException for manager', async () => {
      await expect(
        controller.getSystemLeaderboard(managerUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.getSystemLeaderboard(employeeUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── POST leaderboard/refresh ─────────────────────────────────────────────

  describe('refreshLeaderboard', () => {
    it('should allow admin to trigger a refresh', async () => {
      vi.spyOn(leaderboardService, 'refreshAll').mockResolvedValue(undefined);

      const result = await controller.refreshLeaderboard(adminUser);

      expect(leaderboardService.refreshAll).toHaveBeenCalled();
      expect(result).toEqual({ data: { refreshed: true }, meta: null, error: null });
    });

    it('should throw ForbiddenException for manager', async () => {
      await expect(
        controller.refreshLeaderboard(managerUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for employee', async () => {
      await expect(
        controller.refreshLeaderboard(employeeUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── GET badges/me ────────────────────────────────────────────────────────

  describe('getMyBadges', () => {
    it('should return badges for current user', async () => {
      vi.spyOn(badgesService, 'checkBadges').mockResolvedValue(mockBadges);

      const result = await controller.getMyBadges(employeeUser);

      expect(badgesService.checkBadges).toHaveBeenCalledWith(employeeUser.id, employeeUser.branchId);
      expect(result).toEqual({ data: mockBadges, meta: null, error: null });
    });

    it('should throw NotFoundException when user has no branchId', async () => {
      const userWithoutBranch = { id: 'emp-2', role: UserRole.EMPLOYEE, branchId: null };

      await expect(
        controller.getMyBadges(userWithoutBranch),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
