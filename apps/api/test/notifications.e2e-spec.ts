/**
 * Notifications E2E tests.
 * NotificationsService, PreferencesService, PushService are mocked.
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
import { NotificationsService } from '../src/notifications/notifications.service';
import { PreferencesService } from '../src/notifications/preferences.service';
import { PushService } from '../src/notifications/push.service';
import { BadgesService } from '../src/gamification/badges.service';
import { StreakService } from '../src/gamification/streak.service';
import { LeaderboardService } from '../src/gamification/leaderboard.service';
import { ReportSchedulerService } from '../src/reports/report-scheduler.service';
import { NotificationType, NotificationChannel } from '@smart-attendance/shared';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const EMPLOYEE_USER = { id: 'emp-1', role: 'employee', branchId: 'branch-1' };

const MOCK_NOTIFICATION = {
  id: 'notif-1',
  userId: 'emp-1',
  title: 'Check-in Reminder',
  body: 'Time to check in!',
  type: NotificationType.CHECKIN_REMINDER,
  channel: NotificationChannel.IN_APP,
  isRead: false,
  createdAt: new Date('2024-06-01T07:45:00Z'),
};

const MOCK_PREFERENCES = [
  {
    id: 'pref-1',
    userId: 'emp-1',
    notificationType: NotificationType.CHECKIN_REMINDER,
    pushEnabled: true,
    inAppEnabled: true,
    emailEnabled: false,
  },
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
  notificationsService?: Partial<NotificationsService>;
  preferencesService?: Partial<PreferencesService>;
  pushService?: Partial<PushService>;
}

async function buildApp(user: any, mocks: ServiceMocks = {}) {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.BETTER_AUTH_SECRET = 'test-secret-min-32-chars-long-for-testing';
  process.env.BETTER_AUTH_URL = 'http://localhost:3000';

  const defaultNotificationsService = {
    findByUser: vi.fn().mockResolvedValue([]),
    countUnread: vi.fn().mockResolvedValue(0),
    markAsRead: vi.fn().mockResolvedValue({ ...MOCK_NOTIFICATION, isRead: true }),
    create: vi.fn().mockResolvedValue(MOCK_NOTIFICATION),
  };

  const defaultPreferencesService = {
    getPreferences: vi.fn().mockResolvedValue(MOCK_PREFERENCES),
    updatePreference: vi.fn().mockResolvedValue(MOCK_PREFERENCES[0]),
  };

  const defaultPushService = {
    registerToken: vi.fn().mockResolvedValue(undefined),
    sendPush: vi.fn().mockResolvedValue(undefined),
  };

  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DATABASE_TOKEN)
    .useValue({} as any)
    .overrideProvider(AuthService)
    .useValue(mockAuthService)
    .overrideProvider(APP_GUARD)
    .useClass(buildAuthGuard(user))
    .overrideProvider(NotificationsService)
    .useValue({ ...defaultNotificationsService, ...mocks.notificationsService })
    .overrideProvider(PreferencesService)
    .useValue({ ...defaultPreferencesService, ...mocks.preferencesService })
    .overrideProvider(PushService)
    .useValue({ ...defaultPushService, ...mocks.pushService })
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

describe('Notifications E2E', () => {
  describe('GET /api/notifications', () => {
    it('returns notification list', async () => {
      const findByUser = vi.fn().mockResolvedValue([MOCK_NOTIFICATION]);
      const app = await buildApp(EMPLOYEE_USER, {
        notificationsService: { findByUser },
      });

      const result = await app.inject({ method: 'GET', url: '/api/notifications' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(findByUser).toHaveBeenCalledWith('emp-1', { cursor: undefined, limit: undefined });

      await app.close();
    });

    it('passes pagination params to service', async () => {
      const findByUser = vi.fn().mockResolvedValue([]);
      const app = await buildApp(EMPLOYEE_USER, {
        notificationsService: { findByUser },
      });

      await app.inject({ method: 'GET', url: '/api/notifications?limit=5' });

      expect(findByUser).toHaveBeenCalledWith('emp-1', { cursor: undefined, limit: 5 });

      await app.close();
    });
  });

  describe('GET /api/notifications/unread-count', () => {
    it('returns unread count', async () => {
      const countUnread = vi.fn().mockResolvedValue(7);
      const app = await buildApp(EMPLOYEE_USER, {
        notificationsService: { countUnread },
      });

      const result = await app.inject({ method: 'GET', url: '/api/notifications/unread-count' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data).toEqual({ count: 7 });
      expect(countUnread).toHaveBeenCalledWith('emp-1');

      await app.close();
    });

    it('returns 0 when all notifications are read', async () => {
      const countUnread = vi.fn().mockResolvedValue(0);
      const app = await buildApp(EMPLOYEE_USER, {
        notificationsService: { countUnread },
      });

      const result = await app.inject({ method: 'GET', url: '/api/notifications/unread-count' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body.data.count).toBe(0);

      await app.close();
    });
  });

  describe('PATCH /api/notifications/:id/read', () => {
    it('marks notification as read', async () => {
      const readNotif = { ...MOCK_NOTIFICATION, isRead: true };
      const markAsRead = vi.fn().mockResolvedValue(readNotif);
      const app = await buildApp(EMPLOYEE_USER, {
        notificationsService: { markAsRead },
      });

      const result = await app.inject({
        method: 'PATCH',
        url: '/api/notifications/notif-1/read',
      });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(markAsRead).toHaveBeenCalledWith('notif-1', 'emp-1');

      await app.close();
    });
  });

  describe('GET /api/notifications/preferences', () => {
    it('returns notification preferences', async () => {
      const getPreferences = vi.fn().mockResolvedValue(MOCK_PREFERENCES);
      const app = await buildApp(EMPLOYEE_USER, {
        preferencesService: { getPreferences },
      });

      const result = await app.inject({ method: 'GET', url: '/api/notifications/preferences' });

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.payload);
      expect(body).toHaveProperty('data');
      expect(getPreferences).toHaveBeenCalledWith('emp-1');

      await app.close();
    });
  });

  describe('POST /api/notifications/register-push-token', () => {
    it('registers push token and returns success', async () => {
      const registerToken = vi.fn().mockResolvedValue(undefined);
      const app = await buildApp(EMPLOYEE_USER, {
        pushService: { registerToken },
      });

      const result = await app.inject({
        method: 'POST',
        url: '/api/notifications/register-push-token',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ token: 'ExponentPushToken[xxxxxx]' }),
      });

      expect(result.statusCode).toBe(201);
      const body = JSON.parse(result.payload);
      expect(body.data).toEqual({ success: true });
      expect(registerToken).toHaveBeenCalledWith('emp-1', 'ExponentPushToken[xxxxxx]');

      await app.close();
    });
  });
});
