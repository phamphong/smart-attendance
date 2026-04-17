import { describe, it, expect, vi, beforeEach } from 'vitest';

// Use vi.hoisted to declare mocks that are referenced in vi.mock factories
const {
  mockSendPushNotificationsAsync,
  mockChunkPushNotifications,
  mockIsExpoPushToken,
} = vi.hoisted(() => {
  return {
    mockSendPushNotificationsAsync: vi.fn(),
    mockChunkPushNotifications: vi.fn((msgs: any[]) => [msgs]),
    mockIsExpoPushToken: vi.fn(),
  };
});

// Mock database providers module
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock drizzle-orm
vi.mock('drizzle-orm', () => ({
  eq: vi.fn((field: unknown, value: unknown) => ({ field, value, type: 'eq' })),
  and: vi.fn((...conditions: unknown[]) => ({ conditions, type: 'and' })),
}));

// Mock @smart-attendance/db
vi.mock('@smart-attendance/db', () => ({
  devices: {
    id: 'id',
    userId: 'userId',
    isActive: 'isActive',
    pushToken: 'pushToken',
  },
}));

// Mock expo-server-sdk
vi.mock('expo-server-sdk', () => {
  const ExpoClass = vi.fn().mockImplementation(() => ({
    sendPushNotificationsAsync: mockSendPushNotificationsAsync,
    chunkPushNotifications: mockChunkPushNotifications,
  }));
  (ExpoClass as any).isExpoPushToken = mockIsExpoPushToken;
  return { default: ExpoClass };
});

import { PushService } from './push.service';

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('PushService', () => {
  let service: PushService;
  let mockDb: {
    query: { devices: { findFirst: ReturnType<typeof vi.fn> } };
    update: ReturnType<typeof vi.fn>;
  };

  const VALID_TOKEN = 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]';

  beforeEach(() => {
    vi.clearAllMocks();
    // Reset chunk mock default behavior after clearAllMocks
    mockChunkPushNotifications.mockImplementation((msgs: any[]) => [msgs]);

    mockDb = {
      query: {
        devices: {
          findFirst: vi.fn(),
        },
      },
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
    };

    service = new PushService(mockDb as any);
  });

  // ─── registerToken ────────────────────────────────────────────────────────

  describe('registerToken', () => {
    it('should update push token for active device', async () => {
      const activeDevice = { id: 'device-1', userId: 'user-1', isActive: true };
      mockDb.query.devices.findFirst.mockResolvedValue(activeDevice);

      await service.registerToken('user-1', VALID_TOKEN);

      expect(mockDb.query.devices.findFirst).toHaveBeenCalled();
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('should do nothing when no active device found', async () => {
      mockDb.query.devices.findFirst.mockResolvedValue(null);

      await service.registerToken('user-1', VALID_TOKEN);

      expect(mockDb.update).not.toHaveBeenCalled();
    });
  });

  // ─── sendPush ─────────────────────────────────────────────────────────────

  describe('sendPush', () => {
    it('should send push notification when valid token exists', async () => {
      const device = { id: 'device-1', userId: 'user-1', isActive: true, pushToken: VALID_TOKEN };
      mockDb.query.devices.findFirst.mockResolvedValue(device);
      mockIsExpoPushToken.mockReturnValue(true);
      mockSendPushNotificationsAsync.mockResolvedValue([{ status: 'ok' }]);

      await service.sendPush('user-1', 'Test Title', 'Test Body');

      expect(mockSendPushNotificationsAsync).toHaveBeenCalledWith([
        expect.objectContaining({
          to: VALID_TOKEN,
          title: 'Test Title',
          body: 'Test Body',
          sound: 'default',
        }),
      ]);
    });

    it('should skip silently when device has no push token', async () => {
      const device = { id: 'device-1', userId: 'user-1', isActive: true, pushToken: null };
      mockDb.query.devices.findFirst.mockResolvedValue(device);

      await service.sendPush('user-1', 'Test Title', 'Test Body');

      expect(mockSendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it('should skip silently when no active device found', async () => {
      mockDb.query.devices.findFirst.mockResolvedValue(null);

      await service.sendPush('user-1', 'Test Title', 'Test Body');

      expect(mockSendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it('should skip when push token is invalid', async () => {
      const device = { id: 'device-1', userId: 'user-1', isActive: true, pushToken: 'invalid-token' };
      mockDb.query.devices.findFirst.mockResolvedValue(device);
      mockIsExpoPushToken.mockReturnValue(false);

      await service.sendPush('user-1', 'Test Title', 'Test Body');

      expect(mockSendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it('should log error when ticket status is error', async () => {
      const device = { id: 'device-1', userId: 'user-1', isActive: true, pushToken: VALID_TOKEN };
      mockDb.query.devices.findFirst.mockResolvedValue(device);
      mockIsExpoPushToken.mockReturnValue(true);
      mockSendPushNotificationsAsync.mockResolvedValue([{ status: 'error', message: 'DeviceNotRegistered' }]);

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      await service.sendPush('user-1', 'Test Title', 'Test Body');

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[PUSH] Error sending to user-1'),
        'DeviceNotRegistered',
      );
      consoleSpy.mockRestore();
    });

    it('should catch and log errors thrown during send', async () => {
      const device = { id: 'device-1', userId: 'user-1', isActive: true, pushToken: VALID_TOKEN };
      mockDb.query.devices.findFirst.mockResolvedValue(device);
      mockIsExpoPushToken.mockReturnValue(true);
      mockSendPushNotificationsAsync.mockRejectedValue(new Error('Network error'));

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      await expect(service.sendPush('user-1', 'Test Title', 'Test Body')).resolves.toBeUndefined();
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[PUSH] Failed to send to user-1'),
        expect.any(Error),
      );
      consoleSpy.mockRestore();
    });
  });

  // ─── sendPushBatch ────────────────────────────────────────────────────────

  describe('sendPushBatch', () => {
    it('should send batch notifications for users with valid tokens', async () => {
      const device1 = { id: 'device-1', userId: 'user-1', isActive: true, pushToken: VALID_TOKEN };
      const device2 = { id: 'device-2', userId: 'user-2', isActive: true, pushToken: VALID_TOKEN };
      mockDb.query.devices.findFirst
        .mockResolvedValueOnce(device1)
        .mockResolvedValueOnce(device2);
      mockIsExpoPushToken.mockReturnValue(true);
      mockSendPushNotificationsAsync.mockResolvedValue([{ status: 'ok' }, { status: 'ok' }]);

      const messages = [
        { userId: 'user-1', title: 'Title 1', body: 'Body 1' },
        { userId: 'user-2', title: 'Title 2', body: 'Body 2' },
      ];
      await service.sendPushBatch(messages);

      expect(mockChunkPushNotifications).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ to: VALID_TOKEN, title: 'Title 1' }),
          expect.objectContaining({ to: VALID_TOKEN, title: 'Title 2' }),
        ]),
      );
      expect(mockSendPushNotificationsAsync).toHaveBeenCalled();
    });

    it('should skip users without valid tokens', async () => {
      mockDb.query.devices.findFirst.mockResolvedValue(null);

      await service.sendPushBatch([{ userId: 'user-1', title: 'Title', body: 'Body' }]);

      expect(mockSendPushNotificationsAsync).not.toHaveBeenCalled();
    });

    it('should return early when no valid push messages', async () => {
      mockDb.query.devices.findFirst.mockResolvedValue({ id: 'd1', pushToken: null });

      await service.sendPushBatch([{ userId: 'user-1', title: 'T', body: 'B' }]);

      expect(mockChunkPushNotifications).not.toHaveBeenCalled();
    });

    it('should catch and log batch send errors', async () => {
      const device = { id: 'device-1', userId: 'user-1', isActive: true, pushToken: VALID_TOKEN };
      mockDb.query.devices.findFirst.mockResolvedValue(device);
      mockIsExpoPushToken.mockReturnValue(true);
      mockSendPushNotificationsAsync.mockRejectedValue(new Error('Batch failed'));

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      await expect(
        service.sendPushBatch([{ userId: 'user-1', title: 'T', body: 'B' }]),
      ).resolves.toBeUndefined();
      expect(consoleSpy).toHaveBeenCalledWith('[PUSH] Batch send failed:', expect.any(Error));
      consoleSpy.mockRestore();
    });
  });
});
