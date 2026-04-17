import { Test } from '@nestjs/testing';
import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { DATABASE_TOKEN } from '../src/database/database.providers';
import { AuthService } from '../src/auth/auth.service';
import { BadgesService } from '../src/gamification/badges.service';
import { StreakService } from '../src/gamification/streak.service';
import { LeaderboardService } from '../src/gamification/leaderboard.service';
import { ReportSchedulerService } from '../src/reports/report-scheduler.service';
import { AttendanceService } from '../src/attendance/attendance.service';

const EMPLOYEE_USER = { id: 'emp-1', role: 'employee', branchId: 'branch-1' };

@Injectable()
class TestGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    ctx.switchToHttp().getRequest().user = EMPLOYEE_USER;
    return true;
  }
}

describe('Debug guard override', () => {
  it('APP_GUARD override approach', async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.BETTER_AUTH_SECRET = 'test-secret-min-32-chars-long-for-testing';
    process.env.BETTER_AUTH_URL = 'http://localhost:3000';

    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DATABASE_TOKEN).useValue({} as any)
      .overrideProvider(AuthService).useValue({
        onModuleInit: () => {},
        getAuthInstance: () => ({ api: { getSession: async () => null } }),
        handleAuthRequest: async () => new Response(null, { status: 404 }),
      })
      .overrideProvider(APP_GUARD).useClass(TestGuard)
      .overrideProvider(AttendanceService).useValue({
        getByUser: vi.fn().mockResolvedValue({ records: [], meta: { cursor: null, hasMore: false } }),
        getTodayRecord: vi.fn().mockResolvedValue(null),
        checkIn: vi.fn(),
        checkOut: vi.fn(),
        createManualRecord: vi.fn(),
      })
      .overrideProvider(StreakService).useValue({ calculateStreak: vi.fn().mockResolvedValue({ onTimeStreak: 0, fullTimeStreak: 0 }) })
      .overrideProvider(BadgesService).useValue({ checkBadges: vi.fn().mockResolvedValue([]) })
      .overrideProvider(LeaderboardService).useValue({
        refreshWeekly: vi.fn(), refreshMonthly: vi.fn(),
        getWeeklyRankings: vi.fn().mockResolvedValue([]),
        getMonthlyRankings: vi.fn().mockResolvedValue([]),
        getUserRanking: vi.fn().mockResolvedValue(null),
      })
      .overrideProvider(ReportSchedulerService).useValue({ onModuleInit: vi.fn().mockResolvedValue(undefined) })
      .compile();

    const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const res = await app.inject({ method: 'GET', url: '/api/attendance/me' });
    console.log('Status with APP_GUARD override:', res.statusCode);
    console.log('Payload:', res.payload.substring(0, 300));

    await app.close();
    expect(res.statusCode).toBe(200);
  });
});
