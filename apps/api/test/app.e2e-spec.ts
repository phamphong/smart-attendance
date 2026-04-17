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

/**
 * Minimal guard used in E2E tests.
 * - Uses Reflector to honour @Public() decorator.
 * - Returns 401 for all protected routes (no real session check).
 */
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

describe('App E2E', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    // Set required env vars before module initialization
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.BETTER_AUTH_SECRET = 'test-secret-min-32-chars-long-for-testing';
    process.env.BETTER_AUTH_URL = 'http://localhost:3000';
    process.env.DISABLE_QUEUE = 'true';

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
      .overrideProvider(AuthGuard)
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

  it('GET /health should return ok', async () => {
    const result = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.payload)).toEqual({
      status: 'ok',
      service: 'smart-attendance-api',
    });
  });

  it('GET /api/devices/my should return 401 without auth', async () => {
    const result = await app.inject({
      method: 'GET',
      url: '/api/devices/my',
    });

    expect(result.statusCode).toBe(401);
  });
});
