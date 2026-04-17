import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotificationType } from '@smart-attendance/shared';

// ─── Mock service modules to avoid DB import side effects ─────────────────────
vi.mock('./notifications.service');
vi.mock('./preferences.service');
vi.mock('./push.service');

import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PreferencesService } from './preferences.service';
import { PushService } from './push.service';

// ─── Mock user ────────────────────────────────────────────────────────────────

const currentUser = { id: 'user-1' };

const mockNotification = {
  id: 'notif-1',
  userId: 'user-1',
  title: 'Check-in reminder',
  body: 'Please check in before 9:00',
  type: NotificationType.CHECKIN_REMINDER,
  isRead: false,
  createdAt: new Date(),
};

const mockPaginated = {
  notifications: [mockNotification],
  meta: { nextCursor: null, total: 1 },
};

const mockPreferences = [
  {
    id: 'pref-1',
    userId: 'user-1',
    type: NotificationType.CHECKIN_REMINDER,
    pushEnabled: true,
    inAppEnabled: true,
    emailEnabled: false,
  },
];

describe('NotificationsController', () => {
  let controller: NotificationsController;
  let notificationsService: NotificationsService;
  let preferencesService: PreferencesService;
  let pushService: PushService;

  beforeEach(() => {
    notificationsService = new NotificationsService(null as never);
    preferencesService = new PreferencesService(null as never);
    pushService = new PushService(null as never);
    controller = new NotificationsController(notificationsService, preferencesService, pushService);
  });

  // ─── GET / ────────────────────────────────────────────────────────────────────

  describe('getNotifications', () => {
    it('should return paginated notifications for current user', async () => {
      vi.spyOn(notificationsService, 'findByUser').mockResolvedValue(mockPaginated);

      const result = await controller.getNotifications(currentUser);

      expect(notificationsService.findByUser).toHaveBeenCalledWith(currentUser.id, {
        cursor: undefined,
        limit: undefined,
      });
      expect(result).toEqual({ data: mockPaginated, meta: null, error: null });
    });

    it('should pass cursor and limit when provided', async () => {
      vi.spyOn(notificationsService, 'findByUser').mockResolvedValue(mockPaginated);

      await controller.getNotifications(currentUser, 'cursor-abc', '10');

      expect(notificationsService.findByUser).toHaveBeenCalledWith(currentUser.id, {
        cursor: 'cursor-abc',
        limit: 10,
      });
    });
  });

  // ─── GET unread-count ────────────────────────────────────────────────────────

  describe('getUnreadCount', () => {
    it('should return unread notification count for current user', async () => {
      vi.spyOn(notificationsService, 'countUnread').mockResolvedValue(5);

      const result = await controller.getUnreadCount(currentUser);

      expect(notificationsService.countUnread).toHaveBeenCalledWith(currentUser.id);
      expect(result).toEqual({ data: { count: 5 }, meta: null, error: null });
    });

    it('should return zero when there are no unread notifications', async () => {
      vi.spyOn(notificationsService, 'countUnread').mockResolvedValue(0);

      const result = await controller.getUnreadCount(currentUser);

      expect(result).toEqual({ data: { count: 0 }, meta: null, error: null });
    });
  });

  // ─── PATCH :id/read ──────────────────────────────────────────────────────────

  describe('markAsRead', () => {
    it('should mark a notification as read and return the updated record', async () => {
      const readNotification = { ...mockNotification, isRead: true };
      vi.spyOn(notificationsService, 'markAsRead').mockResolvedValue(readNotification);

      const result = await controller.markAsRead(currentUser, 'notif-1');

      expect(notificationsService.markAsRead).toHaveBeenCalledWith('notif-1', currentUser.id);
      expect(result).toEqual({ data: readNotification, meta: null, error: null });
    });
  });

  // ─── GET preferences ─────────────────────────────────────────────────────────

  describe('getPreferences', () => {
    it('should return notification preferences for current user', async () => {
      vi.spyOn(preferencesService, 'getPreferences').mockResolvedValue(mockPreferences);

      const result = await controller.getPreferences(currentUser);

      expect(preferencesService.getPreferences).toHaveBeenCalledWith(currentUser.id);
      expect(result).toEqual({ data: mockPreferences, meta: null, error: null });
    });
  });

  // ─── PATCH preferences ───────────────────────────────────────────────────────

  describe('updatePreference', () => {
    it('should update a notification preference and return the updated record', async () => {
      const updatedPref = { ...mockPreferences[0], emailEnabled: true };
      vi.spyOn(preferencesService, 'updatePreference').mockResolvedValue(updatedPref);

      const body = {
        type: NotificationType.CHECKIN_REMINDER,
        emailEnabled: true,
      };

      const result = await controller.updatePreference(currentUser, body);

      expect(preferencesService.updatePreference).toHaveBeenCalledWith(
        currentUser.id,
        NotificationType.CHECKIN_REMINDER,
        { emailEnabled: true },
      );
      expect(result).toEqual({ data: updatedPref, meta: null, error: null });
    });
  });

  // ─── POST register-push-token ─────────────────────────────────────────────────

  describe('registerPushToken', () => {
    it('should register a push token and return success', async () => {
      vi.spyOn(pushService, 'registerToken').mockResolvedValue(undefined);

      const result = await controller.registerPushToken({ token: 'token-xyz' }, currentUser);

      expect(pushService.registerToken).toHaveBeenCalledWith(currentUser.id, 'token-xyz');
      expect(result).toEqual({ data: { success: true }, error: null });
    });
  });
});
