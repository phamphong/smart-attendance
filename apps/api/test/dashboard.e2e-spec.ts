/**
 * Dashboard E2E tests.
 * DashboardService is mocked; full HTTP pipeline exercised.
 */
import { Test } from '@nestjs/testing';
import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector, APP_GUARD } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DATABASE_TOKEN } from '../src/database/database.providers';
import { AuthService } from '../src/auth/auth.service';
import { AuthGuard, IS_PUBLIC_KEY } from '../src/common/guards/auth.guard';
import { DashboardService } from '../src/dashboard/dashboard.service';
import { BadgesService } from '../src/gamification/badges.service';
import { StreakService } from '../src/gamification/streak.service';
import { LeaderboardService } from '../src/gamification/leaderboard.service';
import { ReportSchedulerService } from '../src/reports/report-scheduler.service';
import { DashboardBreakpoint } from '@smart-attendance/shared';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const ADMIN_USER = { id: 'admin-1', role: 'admin' };
const MANAGER_USER = { id: 'mgr-1', role: 'manager', branchId: 'branch-1' };
const EMPLOYEE_USER = { id: 'emp-1', role: 'employee', branchId: 'branch-1' };

const MOCK_SUMMARY = {
  present: 20,
  onTime: 15,
  late: 5,
  absent: 3,
  overtime: 2,
  total: 23,
};

const MOCK_TREND = [
  { date: '2024-06-01', present: 18, late: 4, absent: 2 },
  { date: '2024-06-02', present: 20, late: 2, absent: 1 },
];

const mockAuthService = {
  onModuleInit: () => {},
  getAuthInstance: () => ({ api: { getSession: async () => null } }),
  handleAuthRequest: async () => new Response(null, { status: 404 }),
};

function buildAuthGuard(user: any) {
  @Injectable()
  class DynamicTestGuard implements CanActivate {
    constructor(private readonly reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean {
      const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
      if (isPublic) return true;
      context.switchToHttp().getRequest().user = user;
      return true;
    }
  }
  return DynamicTestGuard;
}

async function buildApp(user: any, dashboardServiceMock: Partial<DashboardService>) {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.BETTER_AUTH_SECRET = 'test-secret-min-32-chars-long-for-testing';
  process.env.BETTER_AUTH_URL = 'http://localhost:3000';

  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DATABASE_TOKEN)
    .useValue({} as any)
    .overrideProvider(AuthService)
    .useValue(mockAuthService)
    .overrideProvider(APP_GUARD)
    .useClass(buildAuthGuard(user))
    .overrideProvider(DashboardService)
    .useValue(dashboardServiceMock)
    .overrideProvider(StreakService)
    .useValue({ calculateStreak: vi.fn().mockResolvedValue({ onTimeStreak: 0, fullTimeStreak: 0 }) })
    .overrideProvider(BadgesService)
    .useValue({ checkBadges: vi.fn().mockResolvedValue([]) })
    .overrideProvider(LeaderboardService)
    .useValue({ refreshWeekly: vi.fn(), refreshMonthly: vi.fn(), getWeeklyRankings: vi.fn().mockResolvedValue([]), getMonthlyRankings: vi.fn().mockResolvedValue([]), getUserRanking: vi.fn().mockResolvedValue(null) })
    .overrideProvider(ReportSchedulerService)
    .useValue({ onModuleInit: vi.fn().mockResolvedValue(undefined) })
    .compile();

  const app = module.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(),
  );
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Dashboard E2E', () => {
  describe('GET /api/dashboard/today-summary', () => {
    it('admin gets summary without branchId filter', async () => {
      const mockService = { getTodaySummary: vi.fn().mockResolvedValue(MOCK_SUMMARY) };
      const app = await buildApp(ADMIN_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/dashboard/today-summary' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(mockService.getTodaySummary).toHaveBeenCalledWith(undefined);

      await app.close();
    });

    it('admin can filter by branchId', async () => {
      const mockService = { getTodaySummary: vi.fn().mockResolvedValue(MOCK_SUMMARY) };
      const app = await buildApp(ADMIN_USER, mockService as any);

      await app.inject({ method: 'GET', url: '/api/dashboard/today-summary?branchId=branch-1' });

      expect(mockService.getTodaySummary).toHaveBeenCalledWith('branch-1');

      await app.close();
    });

    it('manager gets their own branch summary', async () => {
      const mockService = { getTodaySummary: vi.fn().mockResolvedValue(MOCK_SUMMARY) };
      const app = await buildApp(MANAGER_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/dashboard/today-summary' });

      expect(result.statusCode).toBe(200);
      expect(mockService.getTodaySummary).toHaveBeenCalledWith('branch-1');

      await app.close();
    });

    it('manager gets 403 when requesting other branch summary', async () => {
      const app = await buildApp(MANAGER_USER, {} as any);

      const result = await app.inject({
        method: 'GET',
        url: '/api/dashboard/today-summary?branchId=branch-999',
      });

      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('employee gets 403', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({ method: 'GET', url: '/api/dashboard/today-summary' });

      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });

  describe('GET /api/dashboard/trend', () => {
    it('admin gets trend data', async () => {
      const mockService = { getTrend: vi.fn().mockResolvedValue(MOCK_TREND) };
      const app = await buildApp(ADMIN_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/dashboard/trend' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(mockService.getTrend).toHaveBeenCalledWith(undefined, 'week');

      await app.close();
    });

    it('manager gets their own branch trend', async () => {
      const mockService = { getTrend: vi.fn().mockResolvedValue(MOCK_TREND) };
      const app = await buildApp(MANAGER_USER, mockService as any);

      await app.inject({ method: 'GET', url: '/api/dashboard/trend?period=month' });

      expect(mockService.getTrend).toHaveBeenCalledWith('branch-1', 'month');

      await app.close();
    });

    it('employee gets 403', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({ method: 'GET', url: '/api/dashboard/trend' });

      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });

  describe('GET /api/dashboard/branch-comparison', () => {
    it('admin gets branch comparison', async () => {
      const mockService = {
        getBranchComparison: vi.fn().mockResolvedValue([
          { branchId: 'branch-1', branchName: 'HQ', presentRate: 0.9 },
        ]),
      };
      const app = await buildApp(ADMIN_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/dashboard/branch-comparison' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');

      await app.close();
    });

    it('manager gets 403', async () => {
      const app = await buildApp(MANAGER_USER, {} as any);

      const result = await app.inject({ method: 'GET', url: '/api/dashboard/branch-comparison' });

      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('employee gets 403', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({ method: 'GET', url: '/api/dashboard/branch-comparison' });

      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });

  describe('GET /api/dashboard/layout', () => {
    it('returns layout for current user', async () => {
      const mockLayout = { id: 'layout-1', userId: 'admin-1', breakpoint: DashboardBreakpoint.LG, layoutData: [] };
      const mockService = { getLayout: vi.fn().mockResolvedValue(mockLayout) };
      const app = await buildApp(ADMIN_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/dashboard/layout' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(mockService.getLayout).toHaveBeenCalledWith('admin-1', DashboardBreakpoint.LG);

      await app.close();
    });

    it('passes breakpoint query param', async () => {
      const mockService = { getLayout: vi.fn().mockResolvedValue(null) };
      const app = await buildApp(ADMIN_USER, mockService as any);

      await app.inject({ method: 'GET', url: `/api/dashboard/layout?breakpoint=${DashboardBreakpoint.SM}` });

      expect(mockService.getLayout).toHaveBeenCalledWith('admin-1', DashboardBreakpoint.SM);

      await app.close();
    });
  });

  describe('PUT /api/dashboard/layout', () => {
    it('saves layout and returns updated data', async () => {
      const savedLayout = { id: 'layout-1', userId: 'admin-1', breakpoint: DashboardBreakpoint.LG, layoutData: [{ x: 0, y: 0 }] };
      const mockService = { saveLayout: vi.fn().mockResolvedValue(savedLayout) };
      const app = await buildApp(ADMIN_USER, mockService as any);

      const result = await app.inject({
        method: 'PUT',
        url: '/api/dashboard/layout',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({
          breakpoint: DashboardBreakpoint.LG,
          layoutData: [{ x: 0, y: 0 }],
        }),
      });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(mockService.saveLayout).toHaveBeenCalledWith(
        'admin-1',
        DashboardBreakpoint.LG,
        [{ x: 0, y: 0 }],
      );

      await app.close();
    });
  });
});
