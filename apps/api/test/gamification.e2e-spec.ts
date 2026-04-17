/**
 * Gamification E2E tests (leaderboard + badges).
 * LeaderboardService and BadgesService are mocked; full HTTP pipeline is exercised.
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
import { LeaderboardService } from '../src/gamification/leaderboard.service';
import { BadgesService } from '../src/gamification/badges.service';
import { StreakService } from '../src/gamification/streak.service';
import { ReportSchedulerService } from '../src/reports/report-scheduler.service';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const ADMIN_USER = { id: 'admin-1', role: 'admin' };
const MANAGER_USER = { id: 'mgr-1', role: 'manager', branchId: 'branch-1' };
const EMPLOYEE_USER = { id: 'emp-1', role: 'employee', branchId: 'branch-1' };

const MOCK_RANKING = [
  { userId: 'emp-1', userName: 'Employee', rank: 1, score: 100 },
  { userId: 'emp-2', userName: 'Other', rank: 2, score: 80 },
];

const MOCK_BADGES = [
  { id: 'badge-punctual', name: 'Punctual', description: 'Always on time', earnedAt: '2024-06-01' },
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

interface ServiceMocks {
  leaderboardService?: Partial<LeaderboardService>;
  badgesService?: Partial<BadgesService>;
}

async function buildApp(user: any, mocks: ServiceMocks = {}) {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.BETTER_AUTH_SECRET = 'test-secret-min-32-chars-long-for-testing';
  process.env.BETTER_AUTH_URL = 'http://localhost:3000';

  const defaultLeaderboardService = {
    getBranchLeaderboard: vi.fn().mockResolvedValue(MOCK_RANKING),
    getSystemLeaderboard: vi.fn().mockResolvedValue(MOCK_RANKING),
    refreshAll: vi.fn().mockResolvedValue(undefined),
    refreshWeekly: vi.fn().mockResolvedValue(undefined),
    refreshMonthly: vi.fn().mockResolvedValue(undefined),
    getWeeklyRankings: vi.fn().mockResolvedValue([]),
    getMonthlyRankings: vi.fn().mockResolvedValue([]),
    getUserRanking: vi.fn().mockResolvedValue(null),
  };

  const defaultBadgesService = {
    checkBadges: vi.fn().mockResolvedValue(MOCK_BADGES),
  };

  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DATABASE_TOKEN)
    .useValue({} as any)
    .overrideProvider(AuthService)
    .useValue(mockAuthService)
    .overrideProvider(APP_GUARD)
    .useClass(buildAuthGuard(user))
    .overrideProvider(LeaderboardService)
    .useValue({ ...defaultLeaderboardService, ...mocks.leaderboardService })
    .overrideProvider(BadgesService)
    .useValue({ ...defaultBadgesService, ...mocks.badgesService })
    .overrideProvider(StreakService)
    .useValue({ calculateStreak: vi.fn().mockResolvedValue({ onTimeStreak: 0, fullTimeStreak: 0 }) })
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

describe('Gamification E2E', () => {
  describe('GET /api/leaderboard/branch/:branchId', () => {
    it('employee can view their own branch leaderboard', async () => {
      const getBranchLeaderboard = vi.fn().mockResolvedValue(MOCK_RANKING);
      const app = await buildApp(EMPLOYEE_USER, {
        leaderboardService: { getBranchLeaderboard },
      });

      const result = await app.inject({
        method: 'GET',
        url: '/api/leaderboard/branch/branch-1',
      });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(Array.isArray(body.data)).toBe(true);
      expect(body).toHaveProperty('meta');
      expect(getBranchLeaderboard).toHaveBeenCalled();

      await app.close();
    });

    it('employee gets 403 when accessing another branch leaderboard', async () => {
      const app = await buildApp(EMPLOYEE_USER, {});

      const result = await app.inject({
        method: 'GET',
        url: '/api/leaderboard/branch/branch-999',
      });

      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('manager can view their own branch leaderboard', async () => {
      const getBranchLeaderboard = vi.fn().mockResolvedValue(MOCK_RANKING);
      const app = await buildApp(MANAGER_USER, {
        leaderboardService: { getBranchLeaderboard },
      });

      const result = await app.inject({
        method: 'GET',
        url: '/api/leaderboard/branch/branch-1',
      });

      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('admin can view any branch leaderboard', async () => {
      const getBranchLeaderboard = vi.fn().mockResolvedValue(MOCK_RANKING);
      const app = await buildApp(ADMIN_USER, {
        leaderboardService: { getBranchLeaderboard },
      });

      const result = await app.inject({
        method: 'GET',
        url: '/api/leaderboard/branch/branch-999',
      });

      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('passes period query param to service', async () => {
      const getBranchLeaderboard = vi.fn().mockResolvedValue([]);
      const app = await buildApp(EMPLOYEE_USER, {
        leaderboardService: { getBranchLeaderboard },
      });

      await app.inject({
        method: 'GET',
        url: '/api/leaderboard/branch/branch-1?period=2024-06',
      });

      expect(getBranchLeaderboard).toHaveBeenCalledWith('branch-1', '2024-06');
      await app.close();
    });
  });

  describe('GET /api/leaderboard/system', () => {
    it('admin can view system leaderboard', async () => {
      const getSystemLeaderboard = vi.fn().mockResolvedValue(MOCK_RANKING);
      const app = await buildApp(ADMIN_USER, {
        leaderboardService: { getSystemLeaderboard },
      });

      const result = await app.inject({
        method: 'GET',
        url: '/api/leaderboard/system',
      });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(getSystemLeaderboard).toHaveBeenCalled();

      await app.close();
    });

    it('manager gets 403 for system leaderboard', async () => {
      const app = await buildApp(MANAGER_USER, {});

      const result = await app.inject({
        method: 'GET',
        url: '/api/leaderboard/system',
      });

      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('employee gets 403 for system leaderboard', async () => {
      const app = await buildApp(EMPLOYEE_USER, {});

      const result = await app.inject({
        method: 'GET',
        url: '/api/leaderboard/system',
      });

      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });

  describe('GET /api/badges/me', () => {
    it('returns badges for employee with a branch', async () => {
      const checkBadges = vi.fn().mockResolvedValue(MOCK_BADGES);
      const app = await buildApp(EMPLOYEE_USER, {
        badgesService: { checkBadges },
      });

      const result = await app.inject({ method: 'GET', url: '/api/badges/me' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(checkBadges).toHaveBeenCalledWith('emp-1', 'branch-1');

      await app.close();
    });

    it('returns 404 when user is not assigned to a branch', async () => {
      const userWithoutBranch = { id: 'admin-1', role: 'admin' };
      const app = await buildApp(userWithoutBranch, {});

      const result = await app.inject({ method: 'GET', url: '/api/badges/me' });

      expect(result.statusCode).toBe(404);
      await app.close();
    });
  });

  describe('POST /api/leaderboard/refresh', () => {
    it('admin can trigger leaderboard refresh', async () => {
      const refreshAll = vi.fn().mockResolvedValue(undefined);
      const app = await buildApp(ADMIN_USER, {
        leaderboardService: { refreshAll },
      });

      const result = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/refresh',
      });

      expect(result.statusCode).toBe(201);
      const body = JSON.parse(result.payload);
      expect(body.data).toEqual({ refreshed: true });
      expect(refreshAll).toHaveBeenCalled();

      await app.close();
    });

    it('manager gets 403 for leaderboard refresh', async () => {
      const app = await buildApp(MANAGER_USER, {});

      const result = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/refresh',
      });

      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('employee gets 403 for leaderboard refresh', async () => {
      const app = await buildApp(EMPLOYEE_USER, {});

      const result = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/refresh',
      });

      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });
});
