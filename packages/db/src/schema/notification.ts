import {
  pgTable,
  text,
  timestamp,
  boolean,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import {
  NotificationType,
  NotificationChannel,
} from '@smart-attendance/shared';

export const notificationTypeEnum = pgEnum('notification_type', [
  NotificationType.CHECKIN_REMINDER,
  NotificationType.CHECKOUT_REMINDER,
  NotificationType.LATE_ALERT,
  NotificationType.LEAVE_STATUS,
  NotificationType.OVERTIME,
  NotificationType.STREAK_MILESTONE,
  NotificationType.REPORT,
]);

export const notificationChannelEnum = pgEnum('notification_channel', [
  NotificationChannel.PUSH,
  NotificationChannel.IN_APP,
  NotificationChannel.EMAIL,
  NotificationChannel.SLACK,
  NotificationChannel.TELEGRAM,
]);

export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  body: text('body').notNull(),
  type: notificationTypeEnum('type').notNull(),
  channel: notificationChannelEnum('channel').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  readAt: timestamp('read_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const notificationPreferences = pgTable('notification_preferences', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  notificationType: notificationTypeEnum('notification_type').notNull(),
  pushEnabled: boolean('push_enabled').notNull().default(true),
  inAppEnabled: boolean('in_app_enabled').notNull().default(true),
  emailEnabled: boolean('email_enabled').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});
