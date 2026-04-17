import {
  pgTable,
  text,
  timestamp,
  boolean,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { DevicePlatform } from '@smart-attendance/shared';

export const devicePlatformEnum = pgEnum('device_platform', [
  DevicePlatform.IOS,
  DevicePlatform.ANDROID,
]);

export const devices = pgTable(
  'devices',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    deviceFingerprint: text('device_fingerprint').notNull(),
    deviceName: text('device_name').notNull(),
    platform: devicePlatformEnum('platform').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    pushToken: text('push_token'),
    boundAt: timestamp('bound_at').notNull().defaultNow(),
    lastChangeAt: timestamp('last_change_at').notNull().defaultNow(),
  },
  (table) => [index('devices_user_id_idx').on(table.userId)],
);
