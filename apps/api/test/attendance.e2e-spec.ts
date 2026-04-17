/**
 * Attendance E2E tests.
 * AttendanceService is mocked; full HTTP pipeline is exercised.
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
import { AttendanceService } from '../src/attendance/attendance.service';
import { BadgesService } from '../src/gamification/badges.service';
import { StreakService } from '../src/gamification/streak.service';
import { LeaderboardService } from '../src/gamification/leaderboard.service';
import { ReportSchedulerService } from '../src/reports/report-scheduler.service';
import { CheckMethod, AttendanceStatus } from '@smart-attendance/shared';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const EMPLOYEE_USER = { id: 'emp-1', role: 'employee', branchId: 'branch-1' };

const MOCK_RECORD = {
  id: 'rec-1',
  userId: 'emp-1',
  branchId: 'branch-1',
  checkInAt: new Date('2024-06-01T08:00:00Z'),
  checkOutAt: null,
  checkInMethod: CheckMethod.WIFI,
  status: AttendanceStatus.ON_TIME,
  isManual: false,
  deviceFingerprint: 'fp-abc',
  wifiSsid: 'Office-WiFi',
  latitude: null,
  longitude: null,
  createdAt: new Date('2024-06-01T08:00:00Z'),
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

async function buildApp(user: any, attendanceServiceMock: Partial<AttendanceService>) {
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
    .overrideProvider(AttendanceService)
    .useValue(attendanceServiceMock)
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

describe('Attendance E2E', () => {
  describe('POST /api/attendance/check-in', () => {
    const validCheckIn = {
      branchId: 'branch-1',
      method: CheckMethod.WIFI,
      deviceFingerprint: 'fp-abc',
      wifiSsid: 'Office-WiFi',
    };

    it('returns 201 with attendance record on valid check-in', async () => {
      const mockService = { checkIn: vi.fn().mockResolvedValue(MOCK_RECORD) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/attendance/check-in',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify(validCheckIn),
      });

      expect(result.statusCode).toBe(201);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(body.error).toBeNull();
      expect(mockService.checkIn).toHaveBeenCalledWith('emp-1', validCheckIn);

      await app.close();
    });

    it('returns 400 when body is missing required fields', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/attendance/check-in',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ method: 'invalid-method' }),
      });

      expect(result.statusCode).toBe(400);
      await app.close();
    });

    it('returns 400 when method is invalid', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/attendance/check-in',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({
          branchId: 'branch-1',
          method: 'teleport',
          deviceFingerprint: 'fp-abc',
        }),
      });

      expect(result.statusCode).toBe(400);
      await app.close();
    });
  });

  describe('POST /api/attendance/check-out', () => {
    const validCheckOut = {
      method: CheckMethod.WIFI,
      deviceFingerprint: 'fp-abc',
      wifiSsid: 'Office-WiFi',
    };

    it('returns 201 with updated record', async () => {
      const checkedOutRecord = { ...MOCK_RECORD, checkOutAt: new Date() };
      const mockService = { checkOut: vi.fn().mockResolvedValue(checkedOutRecord) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/attendance/check-out',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify(validCheckOut),
      });

      expect(result.statusCode).toBe(201);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(mockService.checkOut).toHaveBeenCalledWith('emp-1', validCheckOut);

      await app.close();
    });

    it('returns 400 on invalid body', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/attendance/check-out',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({}),
      });

      expect(result.statusCode).toBe(400);
      await app.close();
    });
  });

  describe('POST /api/attendance/manual', () => {
    const validManual = {
      date: '2024-06-01',
      checkInTime: '08:00',
      checkOutTime: '17:00',
      reason: 'Forgot to check in',
    };

    it('returns 201 with manual record', async () => {
      const manualRecord = { ...MOCK_RECORD, isManual: true };
      const mockService = { createManualRecord: vi.fn().mockResolvedValue(manualRecord) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/attendance/manual',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify(validManual),
      });

      expect(result.statusCode).toBe(201);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(mockService.createManualRecord).toHaveBeenCalledWith('emp-1', validManual);

      await app.close();
    });

    it('returns 400 when date format is wrong', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/attendance/manual',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({
          date: '01/06/2024',
          checkInTime: '08:00',
          checkOutTime: '17:00',
          reason: 'test',
        }),
      });

      expect(result.statusCode).toBe(400);
      await app.close();
    });

    it('returns 400 when reason is missing', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/attendance/manual',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({
          date: '2024-06-01',
          checkInTime: '08:00',
          checkOutTime: '17:00',
        }),
      });

      expect(result.statusCode).toBe(400);
      await app.close();
    });
  });

  describe('GET /api/attendance/today', () => {
    it("returns today's record when one exists", async () => {
      const mockService = { getTodayRecord: vi.fn().mockResolvedValue(MOCK_RECORD) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/attendance/today' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toBeTruthy();
      expect(mockService.getTodayRecord).toHaveBeenCalledWith('emp-1');

      await app.close();
    });

    it('returns null when no record for today', async () => {
      const mockService = { getTodayRecord: vi.fn().mockResolvedValue(null) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/attendance/today' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toBeNull();

      await app.close();
    });
  });

  describe('GET /api/attendance/me', () => {
    it('returns paginated attendance history', async () => {
      const mockService = {
        getByUser: vi.fn().mockResolvedValue({
          records: [MOCK_RECORD],
          meta: { cursor: null, hasMore: false },
        }),
      };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/attendance/me' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(Array.isArray(body.data)).toBe(true);
      expect(body).toHaveProperty('meta');
      expect(mockService.getByUser).toHaveBeenCalledWith('emp-1', {
        startDate: undefined,
        endDate: undefined,
        cursor: undefined,
        limit: 20,
      });

      await app.close();
    });

    it('passes query params to service', async () => {
      const mockService = {
        getByUser: vi.fn().mockResolvedValue({ records: [], meta: { cursor: null, hasMore: false } }),
      };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      await app.inject({
        method: 'GET',
        url: '/api/attendance/me?startDate=2024-01-01&endDate=2024-01-31&limit=10',
      });

      expect(mockService.getByUser).toHaveBeenCalledWith('emp-1', {
        startDate: '2024-01-01',
        endDate: '2024-01-31',
        cursor: undefined,
        limit: 10,
      });

      await app.close();
    });
  });
});
