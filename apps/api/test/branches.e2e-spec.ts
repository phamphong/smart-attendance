/**
 * Branches E2E tests.
 * BranchesService is replaced with a mock; AuthGuard is bypassed.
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
import { BranchesService } from '../src/branches/branches.service';
import { BadgesService } from '../src/gamification/badges.service';
import { StreakService } from '../src/gamification/streak.service';
import { LeaderboardService } from '../src/gamification/leaderboard.service';
import { ReportSchedulerService } from '../src/reports/report-scheduler.service';
import { LocationMethod } from '@smart-attendance/shared';

// ─── Shared fixtures ──────────────────────────────────────────────────────────

const MOCK_BRANCH = {
  id: 'branch-1',
  name: 'HQ',
  address: '1 Test St',
  latitude: 10.0,
  longitude: 106.0,
  geofenceRadius: 100,
  locationMethod: LocationMethod.WIFI_ONLY,
  workSchedule: {
    monday: { check_in: '08:00', check_out: '17:00' },
    tuesday: { check_in: '08:00', check_out: '17:00' },
    wednesday: { check_in: '08:00', check_out: '17:00' },
    thursday: { check_in: '08:00', check_out: '17:00' },
    friday: { check_in: '08:00', check_out: '17:00' },
    saturday: null,
    sunday: null,
  },
  createdAt: new Date('2024-01-01T00:00:00Z'),
  updatedAt: new Date('2024-01-01T00:00:00Z'),
};

const CREATE_BRANCH_BODY = {
  name: 'New Branch',
  address: '2 Test Ave',
  latitude: 10.0,
  longitude: 106.0,
  geofenceRadius: 150,
  locationMethod: LocationMethod.WIFI_ONLY,
  workSchedule: {
    monday: { check_in: '09:00', check_out: '18:00' },
    tuesday: { check_in: '09:00', check_out: '18:00' },
    wednesday: { check_in: '09:00', check_out: '18:00' },
    thursday: { check_in: '09:00', check_out: '18:00' },
    friday: { check_in: '09:00', check_out: '18:00' },
    saturday: null,
    sunday: null,
  },
};

const mockAuthService = {
  onModuleInit: () => {},
  getAuthInstance: () => ({ api: { getSession: async () => null } }),
  handleAuthRequest: async () => new Response(null, { status: 404 }),
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function createTestGuard(user: { id: string; role: string; branchId?: string }) {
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

async function buildApp(
  user: { id: string; role: string; branchId?: string },
  branchesServiceMock: Partial<BranchesService>,
) {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.BETTER_AUTH_SECRET =
    'test-secret-min-32-chars-long-for-testing';
  process.env.BETTER_AUTH_URL = 'http://localhost:3000';

  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DATABASE_TOKEN)
    .useValue({} as any)
    .overrideProvider(AuthService)
    .useValue(mockAuthService)
    .overrideProvider(APP_GUARD)
    .useClass(createTestGuard(user))
    .overrideProvider(BranchesService)
    .useValue(branchesServiceMock)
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

describe('Branches E2E', () => {
  const adminUser = { id: 'admin-1', role: 'admin' };
  const managerUser = { id: 'mgr-1', role: 'manager', branchId: 'branch-1' };
  const employeeUser = { id: 'emp-1', role: 'employee', branchId: 'branch-1' };

  describe('POST /api/branches', () => {
    it('admin can create a branch', async () => {
      const mockService = {
        create: vi.fn().mockResolvedValue({ ...MOCK_BRANCH, name: 'New Branch' }),
      };
      const app = await buildApp(adminUser, mockService as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/branches',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify(CREATE_BRANCH_BODY),
      });

      expect(result.statusCode).toBe(201);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(mockService.create).toHaveBeenCalledOnce();

      await app.close();
    });

    it('non-admin (manager) gets 403', async () => {
      const app = await buildApp(managerUser, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/branches',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify(CREATE_BRANCH_BODY),
      });

      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('non-admin (employee) gets 403', async () => {
      const app = await buildApp(employeeUser, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/branches',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify(CREATE_BRANCH_BODY),
      });

      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('returns 400 when body is invalid (missing required fields)', async () => {
      const app = await buildApp(adminUser, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/branches',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ name: '' }),
      });

      expect(result.statusCode).toBe(400);
      await app.close();
    });
  });

  describe('GET /api/branches', () => {
    it('returns paginated list', async () => {
      const mockService = {
        findAll: vi.fn().mockResolvedValue({
          data: [MOCK_BRANCH],
          meta: { cursor: null, hasMore: false },
        }),
      };
      const app = await buildApp(adminUser, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/branches' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(Array.isArray(body.data)).toBe(true);
      expect(body).toHaveProperty('meta');
      expect(mockService.findAll).toHaveBeenCalledWith({ cursor: undefined, limit: 20 });

      await app.close();
    });

    it('passes cursor and limit query params to service', async () => {
      const mockService = {
        findAll: vi.fn().mockResolvedValue({ data: [], meta: { cursor: null, hasMore: false } }),
      };
      const app = await buildApp(adminUser, mockService as any);

      await app.inject({ method: 'GET', url: '/api/branches?cursor=2024-01-01T00:00:00Z&limit=5' });

      expect(mockService.findAll).toHaveBeenCalledWith({
        cursor: '2024-01-01T00:00:00Z',
        limit: 5,
      });

      await app.close();
    });
  });

  describe('GET /api/branches/:id', () => {
    it('returns a branch by id', async () => {
      const mockService = {
        findById: vi.fn().mockResolvedValue(MOCK_BRANCH),
      };
      const app = await buildApp(adminUser, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/branches/branch-1' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toMatchObject({ id: 'branch-1' });
      expect(mockService.findById).toHaveBeenCalledWith('branch-1');

      await app.close();
    });

    it('returns 404 when branch not found', async () => {
      const { NotFoundException } = await import('@nestjs/common');
      const mockService = {
        findById: vi.fn().mockRejectedValue(
          new NotFoundException('Branch with id "missing" not found'),
        ),
      };
      const app = await buildApp(adminUser, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/branches/missing' });

      expect(result.statusCode).toBe(404);
      await app.close();
    });
  });

  describe('PATCH /api/branches/:id', () => {
    it('admin can update a branch', async () => {
      const updated = { ...MOCK_BRANCH, name: 'Updated HQ' };
      const mockService = {
        update: vi.fn().mockResolvedValue(updated),
        findById: vi.fn().mockResolvedValue(MOCK_BRANCH),
      };
      const app = await buildApp(adminUser, mockService as any);

      const result = await app.inject({
        method: 'PATCH',
        url: '/api/branches/branch-1',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ name: 'Updated HQ' }),
      });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toMatchObject({ name: 'Updated HQ' });

      await app.close();
    });

    it('non-admin gets 403', async () => {
      const app = await buildApp(employeeUser, {} as any);

      const result = await app.inject({
        method: 'PATCH',
        url: '/api/branches/branch-1',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ name: 'Hack' }),
      });

      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });

  describe('DELETE /api/branches/:id', () => {
    it('admin can delete a branch', async () => {
      const mockService = {
        delete: vi.fn().mockResolvedValue({ success: true }),
        findById: vi.fn().mockResolvedValue(MOCK_BRANCH),
      };
      const app = await buildApp(adminUser, mockService as any);

      const result = await app.inject({ method: 'DELETE', url: '/api/branches/branch-1' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toEqual({ success: true });

      await app.close();
    });

    it('non-admin gets 403', async () => {
      const app = await buildApp(employeeUser, {} as any);

      const result = await app.inject({ method: 'DELETE', url: '/api/branches/branch-1' });

      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });
});
