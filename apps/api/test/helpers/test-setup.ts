import { Test, TestingModuleBuilder } from '@nestjs/testing';
import { APP_GUARD } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from '../../src/app.module';
import { AuthGuard } from '../../src/common/guards/auth.guard';
import { AuthService } from '../../src/auth/auth.service';
import { DATABASE_TOKEN } from '../../src/database/database.providers';
import { BadgesService } from '../../src/gamification/badges.service';
import { StreakService } from '../../src/gamification/streak.service';
import { LeaderboardService } from '../../src/gamification/leaderboard.service';
import { ReportSchedulerService } from '../../src/reports/report-scheduler.service';

// ─── Test user fixtures ──────────────────────────────────────────────────────

export interface TestUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'manager' | 'employee';
  branchId?: string;
}

export const ADMIN_USER: TestUser = {
  id: 'admin-1',
  name: 'Admin',
  email: 'admin@test.com',
  role: 'admin',
};

export const MANAGER_USER: TestUser = {
  id: 'manager-1',
  name: 'Manager',
  email: 'manager@test.com',
  role: 'manager',
  branchId: 'branch-1',
};

export const EMPLOYEE_USER: TestUser = {
  id: 'emp-1',
  name: 'Employee',
  email: 'emp@test.com',
  role: 'employee',
  branchId: 'branch-1',
};

// ─── Auth guard factory ──────────────────────────────────────────────────────

export function createAuthGuardFor(user: TestUser) {
  return {
    canActivate: (context: any) => {
      const request = context.switchToHttp().getRequest();
      request.user = user;
      return true;
    },
  };
}

// Class-based guard factory — needed because overrideGuard().useClass() works
// but .useValue() doesn't reliably replace APP_GUARD-registered guards in NestJS.
export function createAuthGuardClassFor(user: TestUser) {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  class DynamicBypassGuard {
    canActivate(context: any): boolean {
      const request = context.switchToHttp().getRequest();
      request.user = user;
      return true;
    }
  }
  return DynamicBypassGuard;
}

// ─── Mock AuthService ────────────────────────────────────────────────────────

export const mockAuthService = {
  onModuleInit: () => {},
  getAuthInstance: () => ({
    api: { getSession: async () => null },
  }),
  handleAuthRequest: async () => new Response(null, { status: 404 }),
};

export function mockAuthServiceForUser(user: TestUser) {
  return {
    onModuleInit: () => {},
    getAuthInstance: () => ({
      api: {
        getSession: async () => ({
          user: { ...user },
          session: { id: `session-${user.id}` },
        }),
      },
    }),
    handleAuthRequest: async () => new Response(null, { status: 404 }),
  };
}

// ─── Gamification stubs (these services have a module-level DI issue in tests)

export const stubStreakService = {
  calculateStreak: vi.fn().mockResolvedValue({ onTimeStreak: 0, fullTimeStreak: 0 }),
};

export const stubBadgesService = {
  checkBadges: vi.fn().mockResolvedValue([]),
};

export const stubLeaderboardService = {
  refreshWeekly: vi.fn().mockResolvedValue(undefined),
  refreshMonthly: vi.fn().mockResolvedValue(undefined),
  getWeeklyRankings: vi.fn().mockResolvedValue([]),
  getMonthlyRankings: vi.fn().mockResolvedValue([]),
  getUserRanking: vi.fn().mockResolvedValue(null),
};

export const stubReportSchedulerService = {
  onModuleInit: vi.fn().mockResolvedValue(undefined),
};

/**
 * Apply the standard set of provider overrides needed for all E2E tests:
 * - DATABASE_TOKEN → empty object (no real DB)
 * - AuthService → mock (no real session handling)
 * - AuthGuard → bypassed, injects currentUser into request
 * - Gamification services → stubs (module DI workaround)
 */
export function applyBaseOverrides(
  builder: TestingModuleBuilder,
  currentUser: TestUser,
): TestingModuleBuilder {
  return builder
    .overrideProvider(DATABASE_TOKEN)
    .useValue({} as any)
    .overrideProvider(AuthService)
    .useValue(mockAuthServiceForUser(currentUser))
    .overrideProvider(StreakService)
    .useValue(stubStreakService)
    .overrideProvider(BadgesService)
    .useValue(stubBadgesService)
    .overrideProvider(LeaderboardService)
    .useValue(stubLeaderboardService)
    .overrideProvider(ReportSchedulerService)
    .useValue(stubReportSchedulerService);
}

// ─── App factory ─────────────────────────────────────────────────────────────

export async function createTestApp(
  currentUser: TestUser,
  serviceOverrides: { token: string | symbol | Function; value: any }[] = [],
): Promise<NestFastifyApplication> {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.BETTER_AUTH_SECRET = 'test-secret-min-32-chars-long-for-testing';
  process.env.BETTER_AUTH_URL = 'http://localhost:3000';
  process.env.DISABLE_QUEUE = 'true';

  let builder = applyBaseOverrides(
    Test.createTestingModule({ imports: [AppModule] }),
    currentUser,
  );

  for (const { token, value } of serviceOverrides) {
    builder = builder.overrideProvider(token).useValue(value);
  }

  const module = await builder.compile();

  const app = module.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(),
  );
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return app;
}
