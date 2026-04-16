import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { NotificationType, NotificationChannel } from '@smart-attendance/shared';

// Mock database providers module to avoid postgres connection on import
vi.mock('../database/database.providers', () => ({
  DATABASE_TOKEN: 'DATABASE_CONNECTION',
}));

// Mock @smart-attendance/db to avoid postgres client on import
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

import { NotificationsService } from './notifications.service';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeNotification(overrides: Partial<{
  id: string;
  userId: string;
  title: string;
  body: string;
  type: NotificationType;
  channel: NotificationChannel;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
}> = {}) {
  return {
    id: 'notif-1',
    userId: 'user-1',
    title: 'Test Notification',
    body: 'You have a new notification.',
    type: NotificationType.LATE_ALERT,
    channel: NotificationChannel.IN_APP,
    isRead: false,
    readAt: null,
    createdAt: new Date('2026-04-01T10:00:00Z'),
    ...overrides,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('NotificationsService', () => {
  let service: NotificationsService;
  let mockDb: {
    insert: ReturnType<typeof vi.fn>;
    select: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    // Build a chainable mock db
    const insertReturning = vi.fn().mockResolvedValue([makeNotification()]);
    const insertValues = vi.fn().mockReturnValue({ returning: insertReturning });
    const insertFn = vi.fn().mockReturnValue({ values: insertValues });

    const selectWhereLimitFn = vi.fn().mockResolvedValue([makeNotification()]);
    const selectWhereOrderLimitFn = vi.fn().mockResolvedValue([makeNotification()]);
    const selectWhereOrderFn = vi.fn().mockReturnValue({ limit: selectWhereOrderLimitFn });
    const selectWhereFn = vi.fn().mockReturnValue({
      orderBy: selectWhereOrderFn,
      limit: selectWhereLimitFn,
    });
    const selectFromFn = vi.fn().mockReturnValue({ where: selectWhereFn });
    const selectFn = vi.fn().mockReturnValue({ from: selectFromFn });

    const updateReturning = vi.fn().mockResolvedValue([makeNotification({ isRead: true, readAt: new Date() })]);
    const updateWhereFn = vi.fn().mockReturnValue({ returning: updateReturning });
    const updateSetFn = vi.fn().mockReturnValue({ where: updateWhereFn });
    const updateFn = vi.fn().mockReturnValue({ set: updateSetFn });

    mockDb = {
      insert: insertFn,
      select: selectFn,
      update: updateFn,
    };

    service = new NotificationsService(mockDb as never);
  });

  describe('create', () => {
    it('should insert and return a notification', async () => {
      const result = await service.create('user-1', {
        title: 'Test',
        body: 'Body',
        type: NotificationType.LATE_ALERT,
        channel: NotificationChannel.IN_APP,
      });

      expect(mockDb.insert).toHaveBeenCalled();
      expect(result).toBeDefined();
      expect(result.userId).toBe('user-1');
    });
  });

  describe('findByUser', () => {
    it('should return notifications with pagination info', async () => {
      const notif1 = makeNotification({ id: 'notif-1', createdAt: new Date('2026-04-02T10:00:00Z') });
      const notif2 = makeNotification({ id: 'notif-2', createdAt: new Date('2026-04-01T10:00:00Z') });

      // Override select to return 2 items (no hasMore since limit+1 check)
      const selectWhereOrderLimitFn = vi.fn().mockResolvedValue([notif1, notif2]);
      const selectWhereOrderFn = vi.fn().mockReturnValue({ limit: selectWhereOrderLimitFn });
      const selectWhereLimitFn = vi.fn().mockResolvedValue([notif1, notif2]);
      const selectWhereFn = vi.fn().mockReturnValue({
        orderBy: selectWhereOrderFn,
        limit: selectWhereLimitFn,
      });
      const selectFromFn = vi.fn().mockReturnValue({ where: selectWhereFn });
      mockDb.select = vi.fn().mockReturnValue({ from: selectFromFn });

      const result = await service.findByUser('user-1', { limit: 20 });

      expect(result.items).toHaveLength(2);
      expect(result.hasMore).toBe(false);
      expect(result.nextCursor).toBeNull();
    });

    it('should set hasMore and nextCursor when there are more items', async () => {
      const items = Array.from({ length: 21 }, (_, i) =>
        makeNotification({ id: `notif-${i}`, createdAt: new Date(`2026-04-${String(i + 1).padStart(2, '0')}T10:00:00Z`) }),
      );

      const selectWhereOrderLimitFn = vi.fn().mockResolvedValue(items);
      const selectWhereOrderFn = vi.fn().mockReturnValue({ limit: selectWhereOrderLimitFn });
      const selectWhereLimitFn = vi.fn().mockResolvedValue(items);
      const selectWhereFn = vi.fn().mockReturnValue({
        orderBy: selectWhereOrderFn,
        limit: selectWhereLimitFn,
      });
      const selectFromFn = vi.fn().mockReturnValue({ where: selectWhereFn });
      mockDb.select = vi.fn().mockReturnValue({ from: selectFromFn });

      const result = await service.findByUser('user-1', { limit: 20 });

      expect(result.items).toHaveLength(20);
      expect(result.hasMore).toBe(true);
      expect(result.nextCursor).not.toBeNull();
    });
  });

  describe('markAsRead', () => {
    it('should mark notification as read when owned by user', async () => {
      const result = await service.markAsRead('notif-1', 'user-1');

      expect(mockDb.update).toHaveBeenCalled();
      expect(result.isRead).toBe(true);
      expect(result.readAt).not.toBeNull();
    });

    it('should throw NotFoundException when notification does not exist', async () => {
      const selectWhereLimitFn = vi.fn().mockResolvedValue([]);
      const selectWhereFn = vi.fn().mockReturnValue({ limit: selectWhereLimitFn });
      const selectFromFn = vi.fn().mockReturnValue({ where: selectWhereFn });
      mockDb.select = vi.fn().mockReturnValue({ from: selectFromFn });

      await expect(service.markAsRead('notif-999', 'user-1')).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when notification belongs to different user', async () => {
      // Return notification owned by different user
      const selectWhereLimitFn = vi.fn().mockResolvedValue([makeNotification({ userId: 'other-user' })]);
      const selectWhereFn = vi.fn().mockReturnValue({ limit: selectWhereLimitFn });
      const selectFromFn = vi.fn().mockReturnValue({ where: selectWhereFn });
      mockDb.select = vi.fn().mockReturnValue({ from: selectFromFn });

      await expect(service.markAsRead('notif-1', 'user-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('countUnread', () => {
    it('should return count of unread notifications', async () => {
      const selectWhereFn = vi.fn().mockResolvedValue([{ count: 5 }]);
      const selectFromFn = vi.fn().mockReturnValue({ where: selectWhereFn });
      mockDb.select = vi.fn().mockReturnValue({ from: selectFromFn });

      const count = await service.countUnread('user-1');

      expect(count).toBe(5);
    });

    it('should return 0 when no unread notifications', async () => {
      const selectWhereFn = vi.fn().mockResolvedValue([{ count: 0 }]);
      const selectFromFn = vi.fn().mockReturnValue({ where: selectWhereFn });
      mockDb.select = vi.fn().mockReturnValue({ from: selectFromFn });

      const count = await service.countUnread('user-1');

      expect(count).toBe(0);
    });
  });
});
