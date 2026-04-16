import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, lt, sql } from 'drizzle-orm';
import { notifications } from '@smart-attendance/db';
import type { Database } from '@smart-attendance/db';
import { NotificationChannel, NotificationType } from '@smart-attendance/shared';
import { DATABASE_TOKEN } from '../database/database.providers';
import { randomUUID } from 'crypto';

export interface CreateNotificationInput {
  title: string;
  body: string;
  type: NotificationType;
  channel: NotificationChannel;
}

export interface FindByUserOptions {
  cursor?: string;
  limit?: number;
}

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
  ) {}

  async create(userId: string, input: CreateNotificationInput) {
    const id = randomUUID();
    const [notification] = await this.db
      .insert(notifications)
      .values({
        id,
        userId,
        title: input.title,
        body: input.body,
        type: input.type,
        channel: input.channel,
      })
      .returning();
    return notification;
  }

  async findByUser(userId: string, options: FindByUserOptions = {}) {
    const limit = options.limit ?? 20;

    let query = this.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit + 1);

    if (options.cursor) {
      // Decode cursor: base64 encoded ISO timestamp
      const cursorDate = new Date(Buffer.from(options.cursor, 'base64').toString('utf8'));
      query = this.db
        .select()
        .from(notifications)
        .where(and(eq(notifications.userId, userId), lt(notifications.createdAt, cursorDate)))
        .orderBy(desc(notifications.createdAt))
        .limit(limit + 1);
    }

    const rows = await query;
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    const nextCursor =
      hasMore && items.length > 0
        ? Buffer.from(items[items.length - 1].createdAt.toISOString()).toString('base64')
        : null;

    return { items, nextCursor, hasMore };
  }

  async markAsRead(notificationId: string, userId: string) {
    const [existing] = await this.db
      .select()
      .from(notifications)
      .where(eq(notifications.id, notificationId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException({
        message: 'Notification not found.',
        error: 'NOTIFICATION_NOT_FOUND',
      });
    }

    if (existing.userId !== userId) {
      throw new NotFoundException({
        message: 'Notification not found.',
        error: 'NOTIFICATION_NOT_FOUND',
      });
    }

    const [updated] = await this.db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(eq(notifications.id, notificationId))
      .returning();

    return updated;
  }

  async countUnread(userId: string): Promise<number> {
    const result = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));

    return result[0]?.count ?? 0;
  }
}
