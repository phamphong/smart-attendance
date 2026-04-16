import {
  pgTable,
  text,
  timestamp,
  date,
  jsonb,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { branches } from './branch';
import {
  SpecialDayType,
  SpecialDayScope,
  StreakMode,
} from '@smart-attendance/shared';
import type { DaySchedule } from './branch';

export const specialDayTypeEnum = pgEnum('special_day_type', [
  SpecialDayType.HOLIDAY,
  SpecialDayType.BRANCH_OFF,
  SpecialDayType.EXTRA_WORK,
]);

export const specialDayScopeEnum = pgEnum('special_day_scope', [
  SpecialDayScope.SYSTEM,
  SpecialDayScope.BRANCH,
]);

export const streakModeEnum = pgEnum('streak_mode', [
  StreakMode.CHILL_DAY,
  StreakMode.ALL_HANDS,
  StreakMode.BONUS_ROUND,
]);

export type CustomLocation = {
  wifiConfigs?: { ssid: string; bssid?: string }[];
  latitude?: number;
  longitude?: number;
  geofenceRadius?: number;
  locationMethod?: string;
};

export const specialDays = pgTable(
  'special_days',
  {
    id: text('id').primaryKey(),
    type: specialDayTypeEnum('type').notNull(),
    scope: specialDayScopeEnum('scope').notNull(),
    branchId: text('branch_id').references(() => branches.id),
    date: date('date').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    streakMode: streakModeEnum('streak_mode'),
    customSchedule: jsonb('custom_schedule').$type<DaySchedule>(),
    customLocation: jsonb('custom_location').$type<CustomLocation>(),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    index('special_days_date_scope_idx').on(table.date, table.scope),
  ],
);
