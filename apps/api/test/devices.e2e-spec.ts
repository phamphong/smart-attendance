/**
 * Devices E2E tests.
 * DevicesService is mocked; full HTTP pipeline is exercised.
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
import { DevicesService } from '../src/devices/devices.service';
import { BadgesService } from '../src/gamification/badges.service';
import { StreakService } from '../src/gamification/streak.service';
import { LeaderboardService } from '../src/gamification/leaderboard.service';
import { ReportSchedulerService } from '../src/reports/report-scheduler.service';
import { DevicePlatform } from '@smart-attendance/shared';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const EMPLOYEE_USER = { id: 'emp-1', role: 'employee', branchId: 'branch-1' };
const ADMIN_USER = { id: 'admin-1', role: 'admin' };

const MOCK_DEVICE = {
  id: 'device-1',
  userId: 'emp-1',
  deviceFingerprint: 'fp-abc',
  deviceName: 'iPhone 15',
  platform: DevicePlatform.IOS,
  isActive: true,
  pushToken: null,
  boundAt: new Date('2024-01-01T00:00:00Z'),
  lastChangeAt: new Date('2024-01-01T00:00:00Z'),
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

async function buildApp(user: any, devicesServiceMock: Partial<DevicesService>) {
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
    .overrideProvider(DevicesService)
    .useValue(devicesServiceMock)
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

describe('Devices E2E', () => {
  describe('POST /api/devices/bind', () => {
    const validBindBody = {
      deviceFingerprint: 'fp-abc',
      deviceName: 'iPhone 15',
      platform: DevicePlatform.IOS,
    };

    it('binds device and returns 201', async () => {
      const mockService = { bindDevice: vi.fn().mockResolvedValue(MOCK_DEVICE) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/devices/bind',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify(validBindBody),
      });

      expect(result.statusCode).toBe(201);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(body.error).toBeNull();
      expect(mockService.bindDevice).toHaveBeenCalledWith('emp-1', validBindBody);

      await app.close();
    });

    it('returns 400 when platform is invalid', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/devices/bind',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({
          deviceFingerprint: 'fp-abc',
          deviceName: 'iPhone 15',
          platform: 'windows_phone',
        }),
      });

      expect(result.statusCode).toBe(400);
      await app.close();
    });

    it('returns 400 when deviceFingerprint is missing', async () => {
      const app = await buildApp(EMPLOYEE_USER, {} as any);

      const result = await app.inject({
        method: 'POST',
        url: '/api/devices/bind',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({
          deviceName: 'iPhone 15',
          platform: DevicePlatform.IOS,
        }),
      });

      expect(result.statusCode).toBe(400);
      await app.close();
    });
  });

  describe('GET /api/devices/my', () => {
    it("returns user's device list", async () => {
      const mockService = { getUserDevices: vi.fn().mockResolvedValue([MOCK_DEVICE]) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/devices/my' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(Array.isArray(body.data)).toBe(true);
      expect(body.data).toHaveLength(1);
      expect(mockService.getUserDevices).toHaveBeenCalledWith('emp-1');

      await app.close();
    });

    it('returns empty array when user has no devices', async () => {
      const mockService = { getUserDevices: vi.fn().mockResolvedValue([]) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/devices/my' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toHaveLength(0);

      await app.close();
    });
  });

  describe('GET /api/devices/active', () => {
    it('returns active device when one exists', async () => {
      const mockService = { getActiveDevice: vi.fn().mockResolvedValue(MOCK_DEVICE) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/devices/active' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toBeTruthy();
      expect(body.data).toMatchObject({ id: 'device-1', isActive: true });

      await app.close();
    });

    it('returns null when no active device', async () => {
      const mockService = { getActiveDevice: vi.fn().mockResolvedValue(null) };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({ method: 'GET', url: '/api/devices/active' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toBeNull();

      await app.close();
    });
  });

  describe('DELETE /api/devices/:id/unbind', () => {
    it('user can unbind their own device', async () => {
      const mockService = {
        getActiveDevice: vi.fn().mockResolvedValue(MOCK_DEVICE),
        getUserDevices: vi.fn().mockResolvedValue([MOCK_DEVICE]),
        unbindDevice: vi.fn().mockResolvedValue({ success: true }),
      };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({
        method: 'DELETE',
        url: '/api/devices/device-1/unbind',
      });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toEqual({ success: true });
      expect(mockService.unbindDevice).toHaveBeenCalledWith('device-1', 'emp-1');

      await app.close();
    });

    it('admin can unbind any device', async () => {
      const adminDevice = { ...MOCK_DEVICE, userId: 'emp-2', id: 'device-2' };
      const mockService = {
        getActiveDevice: vi.fn().mockResolvedValue(null),
        getUserDevices: vi.fn().mockResolvedValue([adminDevice]),
        unbindDevice: vi.fn().mockResolvedValue({ success: true }),
      };
      const app = await buildApp(ADMIN_USER, mockService as any);

      const result = await app.inject({
        method: 'DELETE',
        url: '/api/devices/device-2/unbind',
      });

      expect(result.statusCode).toBe(200);
      await app.close();
    });

    it('returns 403 when user tries to unbind someone else\'s device', async () => {
      const otherDevice = { ...MOCK_DEVICE, userId: 'emp-2', id: 'device-other' };
      const mockService = {
        getActiveDevice: vi.fn().mockResolvedValue(MOCK_DEVICE),
        // getUserDevices returns emp-1's devices, not containing device-other
        getUserDevices: vi.fn().mockResolvedValue([MOCK_DEVICE]),
      };
      const app = await buildApp(EMPLOYEE_USER, mockService as any);

      const result = await app.inject({
        method: 'DELETE',
        url: '/api/devices/device-other/unbind',
      });

      expect(result.statusCode).toBe(403);
      await app.close();
    });
  });
});
