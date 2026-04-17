/**
 * Role-based access control E2E tests.
 * Comprehensive 403/200 scenarios for admin, manager, employee.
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
import { AttendanceService } from '../src/attendance/attendance.service';
import { LeaveService } from '../src/leave/leave.service';
import { DashboardService } from '../src/dashboard/dashboard.service';
import { BadgesService } from '../src/gamification/badges.service';
import { StreakService } from '../src/gamification/streak.service';
import { LeaderboardService } from '../src/gamification/leaderboard.service';
import { ReportSchedulerService } from '../src/reports/report-scheduler.service';
import { LocationMethod, DashboardBreakpoint, LeaveType, LeaveStatus } from '@smart-attendance/shared';

// ─── Users ────────────────────────────────────────────────────────────────────

const ADMIN = { id: 'admin-1', role: 'admin' };
const MANAGER = { id: 'mgr-1', role: 'manager', branchId: 'branch-1' };
const EMPLOYEE = { id: 'emp-1', role: 'employee', branchId: 'branch-1' };

// ─── Mock data ────────────────────────────────────────────────────────────────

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
  createdAt: new Date(),
  updatedAt: new Date(),
};

const MOCK_LEAVE = {
  id: 'leave-1',
  userId: 'emp-1',
  type: LeaveType.ANNUAL,
  startDate: '2024-07-01',
  endDate: '2024-07-05',
  reason: 'Vacation',
  status: LeaveStatus.PENDING,
  createdAt: new Date(),
  updatedAt: new Date(),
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

// ─── Builder ──────────────────────────────────────────────────────────────────

async function buildApp(
  user: any,
  overrides: {
    branchesService?: Partial<BranchesService>;
    attendanceService?: Partial<AttendanceService>;
    leaveService?: Partial<LeaveService>;
    dashboardService?: Partial<DashboardService>;
  } = {},
) {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.BETTER_AUTH_SECRET = 'test-secret-min-32-chars-long-for-testing';
  process.env.BETTER_AUTH_URL = 'http://localhost:3000';

  const defaultBranchesService = {
    create: vi.fn().mockResolvedValue(MOCK_BRANCH),
    findAll: vi.fn().mockResolvedValue({ data: [MOCK_BRANCH], meta: { cursor: null, hasMore: false } }),
    findById: vi.fn().mockResolvedValue(MOCK_BRANCH),
    update: vi.fn().mockResolvedValue(MOCK_BRANCH),
    delete: vi.fn().mockResolvedValue({ success: true }),
    addWifiConfig: vi.fn().mockResolvedValue({}),
    removeWifiConfig: vi.fn().mockResolvedValue({ success: true }),
    getWifiConfigs: vi.fn().mockResolvedValue([]),
    updateWorkSchedule: vi.fn().mockResolvedValue(MOCK_BRANCH),
  };

  const defaultAttendanceService = {
    getByBranch: vi.fn().mockResolvedValue({ records: [], meta: { cursor: null, hasMore: false } }),
    getByUser: vi.fn().mockResolvedValue({ records: [], meta: { cursor: null, hasMore: false } }),
    getTodayRecord: vi.fn().mockResolvedValue(null),
  };

  const defaultLeaveService = {
    findByBranch: vi.fn().mockResolvedValue({ data: [], meta: { cursor: null, hasMore: false } }),
    findByUser: vi.fn().mockResolvedValue({ data: [], meta: { cursor: null, hasMore: false } }),
    findById: vi.fn().mockResolvedValue(MOCK_LEAVE),
    approve: vi.fn().mockResolvedValue({ ...MOCK_LEAVE, status: LeaveStatus.APPROVED }),
    reject: vi.fn().mockResolvedValue({ ...MOCK_LEAVE, status: LeaveStatus.REJECTED }),
    getBalance: vi.fn().mockResolvedValue([]),
  };

  const defaultDashboardService = {
    getTodaySummary: vi.fn().mockResolvedValue({ present: 0, absent: 0 }),
    getTrend: vi.fn().mockResolvedValue([]),
    getBranchComparison: vi.fn().mockResolvedValue([]),
    getTopBranches: vi.fn().mockResolvedValue([]),
    getLayout: vi.fn().mockResolvedValue(null),
    saveLayout: vi.fn().mockResolvedValue(null),
  };

  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DATABASE_TOKEN)
    .useValue({} as any)
    .overrideProvider(AuthService)
    .useValue(mockAuthService)
    .overrideProvider(APP_GUARD)
    .useClass(buildAuthGuard(user))
    .overrideProvider(BranchesService)
    .useValue({ ...defaultBranchesService, ...overrides.branchesService })
    .overrideProvider(AttendanceService)
    .useValue({ ...defaultAttendanceService, ...overrides.attendanceService })
    .overrideProvider(LeaveService)
    .useValue({ ...defaultLeaveService, ...overrides.leaveService })
    .overrideProvider(DashboardService)
    .useValue({ ...defaultDashboardService, ...overrides.dashboardService })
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

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Role-Based Access Control E2E', () => {
  // ─── Branch CRUD ──────────────────────────────────────────────────────────────

  describe('Branch management (admin only)', () => {
    it('admin: POST /api/branches → 201', async () => {
      const app = await buildApp(ADMIN);
      const result = await app.inject({
        method: 'POST',
        url: '/api/branches',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify(CREATE_BRANCH_BODY),
      });
      expect(result.statusCode).toBe(201);
      await app.close();
    });

    it('manager: POST /api/branches → 403', async () => {
      const app = await buildApp(MANAGER);
      const result = await app.inject({
        method: 'POST',
        url: '/api/branches',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify(CREATE_BRANCH_BODY),
      });
      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('employee: POST /api/branches → 403', async () => {
      const app = await buildApp(EMPLOYEE);
      const result = await app.inject({
        method: 'POST',
        url: '/api/branches',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify(CREATE_BRANCH_BODY),
      });
      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('admin: DELETE /api/branches/:id → 200', async () => {
      const app = await buildApp(ADMIN);
      const result = await app.inject({ method: 'DELETE', url: '/api/branches/branch-1' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('manager: DELETE /api/branches/:id → 403', async () => {
      const app = await buildApp(MANAGER);
      const result = await app.inject({ method: 'DELETE', url: '/api/branches/branch-1' });
      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });

  // ─── Branch attendance ────────────────────────────────────────────────────────

  describe('Branch-scoped attendance (manager + admin)', () => {
    it('admin: GET /api/attendance/branch/:id → 200', async () => {
      const app = await buildApp(ADMIN);
      const result = await app.inject({ method: 'GET', url: '/api/attendance/branch/branch-1' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('manager: GET /api/attendance/branch/:own-branch → 200', async () => {
      const app = await buildApp(MANAGER);
      const result = await app.inject({ method: 'GET', url: '/api/attendance/branch/branch-1' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('manager: GET /api/attendance/branch/:other-branch → 403', async () => {
      const app = await buildApp(MANAGER);
      const result = await app.inject({ method: 'GET', url: '/api/attendance/branch/branch-999' });
      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('employee: GET /api/attendance/branch/:id → 403', async () => {
      const app = await buildApp(EMPLOYEE);
      const result = await app.inject({ method: 'GET', url: '/api/attendance/branch/branch-1' });
      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });

  // ─── Personal attendance ──────────────────────────────────────────────────────

  describe('Personal attendance (all roles)', () => {
    it('employee: GET /api/attendance/me → 200', async () => {
      const app = await buildApp(EMPLOYEE);
      const result = await app.inject({ method: 'GET', url: '/api/attendance/me' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('employee: GET /api/attendance/today → 200', async () => {
      const app = await buildApp(EMPLOYEE);
      const result = await app.inject({ method: 'GET', url: '/api/attendance/today' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('manager: GET /api/attendance/me → 200', async () => {
      const app = await buildApp(MANAGER);
      const result = await app.inject({ method: 'GET', url: '/api/attendance/me' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });
  });

  // ─── Branch leaves ────────────────────────────────────────────────────────────

  describe('Branch-scoped leaves (manager + admin)', () => {
    it('admin: GET /api/leaves/branch/:id → 200', async () => {
      const app = await buildApp(ADMIN);
      const result = await app.inject({ method: 'GET', url: '/api/leaves/branch/branch-1' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('manager: GET /api/leaves/branch/:own-branch → 200', async () => {
      const app = await buildApp(MANAGER);
      const result = await app.inject({ method: 'GET', url: '/api/leaves/branch/branch-1' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('manager: GET /api/leaves/branch/:other-branch → 403', async () => {
      const app = await buildApp(MANAGER);
      const result = await app.inject({ method: 'GET', url: '/api/leaves/branch/branch-999' });
      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('employee: GET /api/leaves/branch/:id → 403', async () => {
      const app = await buildApp(EMPLOYEE);
      const result = await app.inject({ method: 'GET', url: '/api/leaves/branch/branch-1' });
      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });

  // ─── Leave approval ───────────────────────────────────────────────────────────

  describe('Leave approval (manager + admin)', () => {
    it('admin: PATCH /api/leaves/:id/approve → 200', async () => {
      const app = await buildApp(ADMIN);
      const result = await app.inject({ method: 'PATCH', url: '/api/leaves/leave-1/approve' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('manager: PATCH /api/leaves/:id/approve → 200', async () => {
      const app = await buildApp(MANAGER);
      const result = await app.inject({ method: 'PATCH', url: '/api/leaves/leave-1/approve' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('employee: PATCH /api/leaves/:id/approve → 403', async () => {
      const app = await buildApp(EMPLOYEE);
      const result = await app.inject({ method: 'PATCH', url: '/api/leaves/leave-1/approve' });
      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('employee: PATCH /api/leaves/:id/reject → 403', async () => {
      const app = await buildApp(EMPLOYEE);
      const result = await app.inject({ method: 'PATCH', url: '/api/leaves/leave-1/reject' });
      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });

  // ─── Dashboard ────────────────────────────────────────────────────────────────

  describe('Dashboard access (admin + manager)', () => {
    it('admin: GET /api/dashboard/today-summary → 200', async () => {
      const app = await buildApp(ADMIN);
      const result = await app.inject({ method: 'GET', url: '/api/dashboard/today-summary' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('manager: GET /api/dashboard/today-summary → 200', async () => {
      const app = await buildApp(MANAGER);
      const result = await app.inject({ method: 'GET', url: '/api/dashboard/today-summary' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('employee: GET /api/dashboard/today-summary → 403', async () => {
      const app = await buildApp(EMPLOYEE);
      const result = await app.inject({ method: 'GET', url: '/api/dashboard/today-summary' });
      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('admin: GET /api/dashboard/branch-comparison → 200', async () => {
      const app = await buildApp(ADMIN);
      const result = await app.inject({ method: 'GET', url: '/api/dashboard/branch-comparison' });
      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('manager: GET /api/dashboard/branch-comparison → 403', async () => {
      const app = await buildApp(MANAGER);
      const result = await app.inject({ method: 'GET', url: '/api/dashboard/branch-comparison' });
      expect(result.statusCode).toBe(403);
      await app.close();
    });

    it('employee: GET /api/dashboard/branch-comparison → 403', async () => {
      const app = await buildApp(EMPLOYEE);
      const result = await app.inject({ method: 'GET', url: '/api/dashboard/branch-comparison' });
      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });

  // ─── WiFi config (admin + manager) ───────────────────────────────────────────

  describe('WiFi config management (admin + manager)', () => {
    it('admin: POST /api/branches/:id/wifi → 201', async () => {
      const app = await buildApp(ADMIN);
      const result = await app.inject({
        method: 'POST',
        url: '/api/branches/branch-1/wifi',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ ssid: 'Office-WiFi', bssid: 'AA:BB:CC:DD:EE:FF' }),
      });
      expect(result.statusCode).toBe(201);
      await app.close();
    });

    it('manager: POST /api/branches/:id/wifi → 201', async () => {
      const app = await buildApp(MANAGER);
      const result = await app.inject({
        method: 'POST',
        url: '/api/branches/branch-1/wifi',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ ssid: 'Office-WiFi' }),
      });
      expect(result.statusCode).toBe(201);
      await app.close();
    });

    it('employee: POST /api/branches/:id/wifi → 403', async () => {
      const app = await buildApp(EMPLOYEE);
      const result = await app.inject({
        method: 'POST',
        url: '/api/branches/branch-1/wifi',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ ssid: 'Office-WiFi' }),
      });
      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });
});
