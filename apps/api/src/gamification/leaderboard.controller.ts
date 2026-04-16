import {
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { LeaderboardService, currentMonthPeriod } from './leaderboard.service';
import { BadgesService } from './badges.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '@smart-attendance/shared';

interface AuthUser {
  id: string;
  role?: UserRole;
  branchId?: string | null;
}

@Controller('api')
export class LeaderboardController {
  constructor(
    private readonly leaderboardService: LeaderboardService,
    private readonly badgesService: BadgesService,
  ) {}

  // ─── GET /api/leaderboard/branch/:branchId ────────────────────────────────

  @Get('leaderboard/branch/:branchId')
  async getBranchLeaderboard(
    @Param('branchId') branchId: string,
    @CurrentUser() currentUser: AuthUser,
    @Query('period') period?: string,
  ) {
    const resolvedPeriod = period ?? currentMonthPeriod();

    if (currentUser.role === UserRole.ADMIN) {
      // Admin can see any branch
    } else if (currentUser.role === UserRole.MANAGER) {
      // Manager can only see their own branch
      if (currentUser.branchId !== branchId) {
        throw new ForbiddenException('Managers can only view their own branch leaderboard');
      }
    } else {
      // Employee can only see their own branch
      if (currentUser.branchId !== branchId) {
        throw new ForbiddenException('Employees can only view their own branch leaderboard');
      }
    }

    const data = await this.leaderboardService.getBranchLeaderboard(branchId, resolvedPeriod);
    return { data, meta: { period: resolvedPeriod }, error: null };
  }

  // ─── GET /api/leaderboard/system ─────────────────────────────────────────

  @Get('leaderboard/system')
  async getSystemLeaderboard(
    @CurrentUser() currentUser: AuthUser,
    @Query('period') period?: string,
  ) {
    if (currentUser.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can view the system leaderboard');
    }

    const resolvedPeriod = period ?? currentMonthPeriod();
    const data = await this.leaderboardService.getSystemLeaderboard(resolvedPeriod);
    return { data, meta: { period: resolvedPeriod }, error: null };
  }

  // ─── POST /api/leaderboard/refresh ───────────────────────────────────────

  @Post('leaderboard/refresh')
  async refreshLeaderboard(@CurrentUser() currentUser: AuthUser) {
    if (currentUser.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can trigger leaderboard refresh');
    }

    await this.leaderboardService.refreshAll();
    return { data: { refreshed: true }, meta: null, error: null };
  }

  // ─── GET /api/badges/me ───────────────────────────────────────────────────

  @Get('badges/me')
  async getMyBadges(@CurrentUser() currentUser: AuthUser) {
    if (!currentUser.branchId) {
      throw new NotFoundException('User is not assigned to a branch');
    }

    const data = await this.badgesService.checkBadges(
      currentUser.id,
      currentUser.branchId,
    );
    return { data, meta: null, error: null };
  }
}
