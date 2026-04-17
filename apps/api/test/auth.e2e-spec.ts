/**
 * Auth E2E tests — verifies guard behavior through the full NestJS pipeline.
 * No real DB is needed; DATABASE_TOKEN and AuthService are mocked.
 */
import { Test } from '@nestjs/testing';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DATABASE_TOKEN } from '../src/database/database.providers';
import { AuthService } from '../src/auth/auth.service';
import { AuthGuard, IS_PUBLIC_KEY } from '../src/common/guards/auth.guard';
import { BadgesService } from '../src/gamification/badges.service';
import { StreakService } from '../src/gamification/streak.service';
import { LeaderboardService } from '../src/gamification/leaderboard.service';
import { ReportSchedulerService } from '../src/reports/report-scheduler.service';

@Injectable()
class TestAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    throw new UnauthorizedException('No valid session');
  }
}

describe('Auth E2E — guard behavior', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.BETTER_AUTH_SECRET =
      'test-secret-min-32-chars-long-for-testing';
    process.env.BETTER_AUTH_URL = 'http://localhost:3000';

    const module = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DATABASE_TOKEN)
      .useValue({} as any)
      .overrideProvider(AuthService)
      .useValue({
        onModuleInit: () => {},
        getAuthInstance: () => ({
          api: { getSession: async () => null },
        }),
        handleAuthRequest: async () => new Response(null, { status: 404 }),
      })
      .overrideGuard(AuthGuard)
      .useClass(TestAuthGuard)
      .overrideProvider(StreakService)
      .useValue({ calculateStreak: vi.fn().mockResolvedValue({ onTimeStreak: 0, fullTimeStreak: 0 }) })
      .overrideProvider(BadgesService)
      .useValue({ checkBadges: vi.fn().mockResolvedValue([]) })
      .overrideProvider(LeaderboardService)
      .useValue({ refreshWeekly: vi.fn(), refreshMonthly: vi.fn(), getWeeklyRankings: vi.fn().mockResolvedValue([]), getMonthlyRankings: vi.fn().mockResolvedValue([]), getUserRanking: vi.fn().mockResolvedValue(null) })
      .overrideProvider(ReportSchedulerService)
      .useValue({ onModuleInit: vi.fn().mockResolvedValue(undefined) })
      .compile();

    app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Public routes', () => {
    it('GET /health — returns 200 without auth', async () => {
      const result = await app.inject({ method: 'GET', url: '/health' });

      expect(result.statusCode).toBe(200);
      expect(JSON.parse(result.payload)).toMatchObject({ status: 'ok' });
    });
  });

  describe('Auth routes are public (no 401)', () => {
    it('GET /api/auth/get-session — does not return 401', async () => {
      const result = await app.inject({
        method: 'GET',
        url: '/api/auth/get-session',
      });
      // Auth routes proxy to better-auth; mock returns 404, but NOT 401 from our guard
      expect(result.statusCode).not.toBe(401);
    });
  });

  describe('Protected routes require auth', () => {
    it('GET /api/devices/my — returns 401 without auth', async () => {
      const result = await app.inject({
        method: 'GET',
        url: '/api/devices/my',
      });
      expect(result.statusCode).toBe(401);
    });

    it('GET /api/attendance/me — returns 401 without auth', async () => {
      const result = await app.inject({
        method: 'GET',
        url: '/api/attendance/me',
      });
      expect(result.statusCode).toBe(401);
    });

    it('GET /api/branches — returns 401 without auth', async () => {
      const result = await app.inject({
        method: 'GET',
        url: '/api/branches',
      });
      expect(result.statusCode).toBe(401);
    });

    it('GET /api/leaves/me — returns 401 without auth', async () => {
      const result = await app.inject({
        method: 'GET',
        url: '/api/leaves/me',
      });
      expect(result.statusCode).toBe(401);
    });

    it('GET /api/notifications — returns 401 without auth', async () => {
      const result = await app.inject({
        method: 'GET',
        url: '/api/notifications',
      });
      expect(result.statusCode).toBe(401);
    });

    it('GET /api/dashboard/today-summary — returns 401 without auth', async () => {
      const result = await app.inject({
        method: 'GET',
        url: '/api/dashboard/today-summary',
      });
      expect(result.statusCode).toBe(401);
    });
  });
});
