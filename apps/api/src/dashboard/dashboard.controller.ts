import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Put,
  Query,
} from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { DashboardBreakpoint, UserRole } from '@smart-attendance/shared';

interface AuthUser {
  id: string;
  role?: UserRole;
  branchId?: string;
}

@Controller('api/dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('today-summary')
  async getTodaySummary(
    @CurrentUser() user: AuthUser,
    @Query('branchId') branchId?: string,
  ) {
    // Managers can only see their own branch
    if (user.role === UserRole.MANAGER) {
      if (branchId && branchId !== user.branchId) {
        throw new ForbiddenException('Managers can only view their own branch summary');
      }
      const data = await this.dashboardService.getTodaySummary(user.branchId);
      return { data, meta: null, error: null };
    }

    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins and managers can access dashboard');
    }

    const data = await this.dashboardService.getTodaySummary(branchId);
    return { data, meta: null, error: null };
  }

  @Get('trend')
  async getTrend(
    @CurrentUser() user: AuthUser,
    @Query('branchId') branchId?: string,
    @Query('period') period?: 'week' | 'month',
  ) {
    if (user.role === UserRole.MANAGER) {
      if (branchId && branchId !== user.branchId) {
        throw new ForbiddenException('Managers can only view their own branch trend');
      }
      const data = await this.dashboardService.getTrend(user.branchId, period ?? 'week');
      return { data, meta: null, error: null };
    }

    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins and managers can access dashboard');
    }

    const data = await this.dashboardService.getTrend(branchId, period ?? 'week');
    return { data, meta: null, error: null };
  }

  @Get('branch-comparison')
  async getBranchComparison(@CurrentUser() user: AuthUser) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can access branch comparison');
    }
    const data = await this.dashboardService.getBranchComparison();
    return { data, meta: null, error: null };
  }

  @Get('top-branches')
  async getTopBranches(
    @CurrentUser() user: AuthUser,
    @Query('limit') limitStr?: string,
  ) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can access top branches');
    }
    const limit = limitStr ? parseInt(limitStr, 10) : 10;
    const data = await this.dashboardService.getTopBranches(limit);
    return { data, meta: null, error: null };
  }

  @Get('layout')
  async getLayout(
    @CurrentUser() user: AuthUser,
    @Query('breakpoint') breakpoint?: DashboardBreakpoint,
  ) {
    const bp = breakpoint ?? DashboardBreakpoint.LG;
    const data = await this.dashboardService.getLayout(user.id, bp);
    return { data, meta: null, error: null };
  }

  @Put('layout')
  async saveLayout(
    @CurrentUser() user: AuthUser,
    @Body() body: { breakpoint: DashboardBreakpoint; layoutData: unknown },
  ) {
    const data = await this.dashboardService.saveLayout(user.id, body.breakpoint, body.layoutData);
    return { data, meta: null, error: null };
  }
}
