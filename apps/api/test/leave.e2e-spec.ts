/**
 * Leave E2E tests.
 * LeaveService is mocked; full HTTP pipeline is exercised.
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
import { LeaveService } from '../src/leave/leave.service';
import { BadgesService } from '../src/gamification/badges.service';
import { StreakService } from '../src/gamification/streak.service';
import { LeaderboardService } from '../src/gamification/leaderboard.service';
import { ReportSchedulerService } from '../src/reports/report-scheduler.service';
import { LeaveType, LeaveStatus } from '@smart-attendance/shared';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const EMPLOYEE_USER = { id: 'emp-1', role: 'employee', branchId: 'branch-1' };
const MANAGER_USER = { id: 'mgr-1', role: 'manager', branchId: 'branch-1' };
const ADMIN_USER = { id: 'admin-1', role: 'admin' };

const MOCK_LEAVE = {
  id: 'leave-1',
  userId: 'emp-1',
  type: LeaveType.ANNUAL,
  startDate: '2024-07-01',
  endDate: '2024-07-05',
  reason: 'Vacation',
  status: LeaveStatus.PENDING,
  createdAt: new Date('2024-06-01T00:00:00Z'),
  updatedAt: new Date('2024-06-01T00:00:00Z'),
};

const CREATE_LEAVE_BODY = {
  type: LeaveType.ANNUAL,
  startDate: '2024-07-01',
  endDate: '2024-07-05',
  reason: 'Vacation',
};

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

async function buildApp(user: any, leaveServiceMock: Partial<LeaveService>) {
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
    .overrideProvider(LeaveService)
    .useValue(leaveServiceMock)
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

describe('Leave E2E', () => {
  describe('POST /api/leaves', () => {
    it('creates a leave request and returns 201', async () => {
      const mockService = { create: vi.fn().mockResolvedValue(MOCK_LEAVE) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/leaves',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify(CREATE_LEAVE_BODY),
      });

      expect(result.statusCode).toBe(201);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(body.error).toBeNull();
      expect(mockService.create).toHaveBeenCalledWith('emp-1', CREATE_LEAVE_BODY);

      await app.close();
    });

    it('returns 400 when leave type is invalid', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/leaves',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({
          type: 'sabbatical',
          startDate: '2024-07-01',
          endDate: '2024-07-05',
        }),
      });

      expect(result.statusCode).toBe(400);
      await app.close();
    });

    it('returns 400 when startDate is after endDate', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/leaves',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({
          type: LeaveType.ANNUAL,
          startDate: '2024-07-10',
          endDate: '2024-07-05',
        }),
      });

      expect(result.statusCode).toBe(400);
      await app.close();
    });
  });

  describe('GET /api/leaves/me', () => {
    it("returns the current user's leave requests", async () => {
      const mockService = {
        findByUser: vi.fn().mockResolvedValue({
          data: [MOCK_LEAVE],
          meta: { cursor: null, hasMore: false },
        }),
      };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/leaves/me' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(Array.isArray(body.data)).toBe(true);
      expect(body).toHaveProperty('meta');
      expect(mockService.findByUser).toHaveBeenCalledWith('emp-1', {
        status: undefined,
        cursor: undefined,
        limit: 20,
      });

      await app.close();
    });

    it('passes status filter query param', async () => {
      const mockService = {
        findByUser: vi.fn().mockResolvedValue({ data: [], meta: { cursor: null, hasMore: false } }),
      };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      await app.inject({
        method: 'GET',
        url: `/api/leaves/me?status=${LeaveStatus.PENDING}`,
      });

      expect(mockService.findByUser).toHaveBeenCalledWith('emp-1', {
        status: LeaveStatus.PENDING,
        cursor: undefined,
        limit: 20,
      });

      await app.close();
    });
  });

  describe('GET /api/leaves/balance', () => {
    it('returns leave balance for current user', async () => {
      const mockBalance = [
        { type: LeaveType.ANNUAL, total: 12, used: 3, remaining: 9 },
        { type: LeaveType.SICK, total: 5, used: 0, remaining: 5 },
      ];
      const mockService = { getBalance: vi.fn().mockResolvedValue(mockBalance) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/leaves/balance' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(mockService.getBalance).toHaveBeenCalledWith('emp-1', new Date().getFullYear());

      await app.close();
    });
  });

  describe('PATCH /api/leaves/:id/approve', () => {
    it('manager can approve a leave request', async () => {
      const approved = { ...MOCK_LEAVE, status: LeaveStatus.APPROVED };
      const mockService = {
        approve: vi.fn().mockResolvedValue(approved),
        findById: vi.fn().mockResolvedValue(MOCK_LEAVE),
      };
      const app = await buildApp(MANAGER_USER, mockService as any);

      const result = await app.inject({ method: 'PATCH', url: '/api/leaves/leave-1/approve' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toMatchObject({ status: LeaveStatus.APPROVED });
      expect(mockService.approve).toHaveBeenCalledWith('leave-1', 'mgr-1');

      await app.close();
    });

    it('admin can approve a leave request', async () => {
      const approved = { ...MOCK_LEAVE, status: LeaveStatus.APPROVED };
      const mockService = {
        approve: vi.fn().mockResolvedValue(approved),
        findById: vi.fn().mockResolvedValue(MOCK_LEAVE),
      };
      const app = await buildApp(ADMIN_USER, mockService as any);

      const result = await app.inject({ method: 'PATCH', url: '/api/leaves/leave-1/approve' });

      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('employee cannot approve a leave request (403)', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({ method: 'PATCH', url: '/api/leaves/leave-1/approve' });

      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });

  describe('PATCH /api/leaves/:id/reject', () => {
    it('manager can reject a leave request', async () => {
      const rejected = { ...MOCK_LEAVE, status: LeaveStatus.REJECTED };
      const mockService = {
        reject: vi.fn().mockResolvedValue(rejected),
        findById: vi.fn().mockResolvedValue(MOCK_LEAVE),
      };
      const app = await buildApp(MANAGER_USER, mockService as any);

      const result = await app.inject({ method: 'PATCH', url: '/api/leaves/leave-1/reject' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toMatchObject({ status: LeaveStatus.REJECTED });
      expect(mockService.reject).toHaveBeenCalledWith('leave-1', 'mgr-1');

      await app.close();
    });

    it('employee cannot reject a leave request (403)', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({ method: 'PATCH', url: '/api/leaves/leave-1/reject' });

      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });
});
