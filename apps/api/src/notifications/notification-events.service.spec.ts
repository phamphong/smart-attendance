import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotificationType, NotificationChannel } from '@smart-attendance/shared';

// Mock database providers module
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db
vi.mock('@smart-attendance/db', () => ({
  notifications: {
    id: 'id',
    userId: 'userId',
    title: 'title',
    body: 'body',
    type: 'type',
    channel: 'channel',
    isRead: 'isRead',
    readAt: 'readAt',
    createdAt: 'createdAt',
  },
  notificationPreferences: {
    id: 'id',
    userId: 'userId',
    notificationType: 'notificationType',
    pushEnabled: 'pushEnabled',
    inAppEnabled: 'inAppEnabled',
    emailEnabled: 'emailEnabled',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
}));

// Mock drizzle-orm
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'eq' })),
  and: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'and' })),
  desc: vi.fn((field: unknown) => ({ field, type: 'desc' })),
  lt: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'lt' })),
  sql: vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => ({
    strings,
    values,
    type: 'sql',
  })),
}));

import { NotificationEventsService } from './notification-events.service';
import { NotificationsService } from './notifications.service';
import { PreferencesService } from './preferences.service';
import { PushService } from './push.service';

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('NotificationEventsService', () => {
  let service: NotificationEventsService;
  let notificationsService: { create: ReturnType<typeof vi.fn> };
  let preferencesService: { getPreferenceForType: ReturnType<typeof vi.fn> };
  let pushService: { sendPush: ReturnType<typeof vi.fn> };

  const defaultPref = {
    userId: 'manager-1',
    notificationType: NotificationType.LATE_ALERT,
    pushEnabled: true,
    inAppEnabled: true,
    emailEnabled: false,
  };

  beforeEach(() => {
    notificationsService = {
      create: vi.fn().mockResolvedValue({
        id: 'notif-1',
        userId: 'manager-1',
        title: 'Test',
        body: 'Body',
        type: NotificationType.LATE_ALERT,
        channel: NotificationChannel.IN_APP,
        isRead: false,
        readAt: null,
        createdAt: new Date(),
      }),
    };

    preferencesService = {
      getPreferenceForType: vi.fn().mockResolvedValue(defaultPref),
    };

    pushService = {
      sendPush: vi.fn().mockResolvedValue(undefined),
    };

    service = new NotificationEventsService(
      notificationsService as unknown as NotificationsService,
      preferencesService as unknown as PreferencesService,
      pushService as unknown as PushService,
    );
  });

  describe('onEmployeeLate', () => {
    it('should create in-app notification and send push when both enabled', async () => {
      preferencesService.getPreferenceForType.mockResolvedValue({
        ...defaultPref,
        pushEnabled: true,
        inAppEnabled: true,
      });

      await service.onEmployeeLate('employee-1', 'manager-1', 'HQ Branch');

      expect(preferencesService.getPreferenceForType).toHaveBeenCalledWith(
        'manager-1',
        NotificationType.LATE_ALERT,
      );
      expect(notificationsService.create).toHaveBeenCalledWith(
        'manager-1',
        expect.objectContaining({
          type: NotificationType.LATE_ALERT,
          channel: NotificationChannel.IN_APP,
        }),
      );
      expect(pushService.sendPush).toHaveBeenCalledWith(
        'manager-1',
        expect.any(String),
        expect.any(String),
      );
    });

    it('should skip push when pushEnabled is false', async () => {
      preferencesService.getPreferenceForType.mockResolvedValue({
        ...defaultPref,
        pushEnabled: false,
        inAppEnabled: true,
      });

      await service.onEmployeeLate('employee-1', 'manager-1', 'HQ Branch');

      expect(notificationsService.create).toHaveBeenCalled();
      expect(pushService.sendPush).not.toHaveBeenCalled();
    });

    it('should skip in-app notification when inAppEnabled is false', async () => {
      preferencesService.getPreferenceForType.mockResolvedValue({
        ...defaultPref,
        pushEnabled: true,
        inAppEnabled: false,
      });

      await service.onEmployeeLate('employee-1', 'manager-1', 'HQ Branch');

      expect(notificationsService.create).not.toHaveBeenCalled();
      expect(pushService.sendPush).toHaveBeenCalled();
    });
  });

  describe('onLeaveStatusChanged', () => {
    it('should notify employee about leave status change', async () => {
      preferencesService.getPreferenceForType.mockResolvedValue({
        userId: 'employee-1',
        notificationType: NotificationType.LEAVE_STATUS,
        pushEnabled: true,
        inAppEnabled: true,
        emailEnabled: false,
      });

      await service.onLeaveStatusChanged('leave-1', 'employee-1', 'approved');

      expect(preferencesService.getPreferenceForType).toHaveBeenCalledWith(
        'employee-1',
        NotificationType.LEAVE_STATUS,
      );
      expect(notificationsService.create).toHaveBeenCalledWith(
        'employee-1',
        expect.objectContaining({
          type: NotificationType.LEAVE_STATUS,
          channel: NotificationChannel.IN_APP,
        }),
      );
      expect(pushService.sendPush).toHaveBeenCalledWith(
        'employee-1',
        expect.any(String),
        expect.any(String),
      );
    });

    it('should include status in notification body', async () => {
      preferencesService.getPreferenceForType.mockResolvedValue({
        ...defaultPref,
        userId: 'employee-1',
        notificationType: NotificationType.LEAVE_STATUS,
      });

      await service.onLeaveStatusChanged('leave-1', 'employee-1', 'rejected');

      expect(notificationsService.create).toHaveBeenCalledWith(
        'employee-1',
        expect.objectContaining({
          body: expect.stringContaining('rejected'),
        }),
      );
    });
  });

  describe('onLeaveRequested', () => {
    it('should notify manager about new leave request', async () => {
      preferencesService.getPreferenceForType.mockResolvedValue({
        ...defaultPref,
        notificationType: NotificationType.LEAVE_STATUS,
      });

      await service.onLeaveRequested('leave-1', 'employee-1', 'manager-1');

      expect(preferencesService.getPreferenceForType).toHaveBeenCalledWith(
        'manager-1',
        NotificationType.LEAVE_STATUS,
      );
      expect(notificationsService.create).toHaveBeenCalledWith(
        'manager-1',
        expect.objectContaining({
          type: NotificationType.LEAVE_STATUS,
        }),
      );
    });
  });

  describe('onStreakMilestone', () => {
    it('should notify employee about streak milestone', async () => {
      preferencesService.getPreferenceForType.mockResolvedValue({
        userId: 'employee-1',
        notificationType: NotificationType.STREAK_MILESTONE,
        pushEnabled: true,
        inAppEnabled: true,
        emailEnabled: false,
      });

      await service.onStreakMilestone('employee-1', 'perfect_attendance', 30);

      expect(preferencesService.getPreferenceForType).toHaveBeenCalledWith(
        'employee-1',
        NotificationType.STREAK_MILESTONE,
      );
      expect(notificationsService.create).toHaveBeenCalledWith(
        'employee-1',
        expect.objectContaining({
          type: NotificationType.STREAK_MILESTONE,
          body: expect.stringContaining('30'),
        }),
      );
    });
  });
});
