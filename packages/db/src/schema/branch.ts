import {
  pgTable,
  text,
  timestamp,
  real,
  jsonb,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { LocationMethod } from '@smart-attendance/shared';

export const locationMethodEnum = pgEnum('location_method', [
  LocationMethod.WIFI_ONLY,
  LocationMethod.GPS_ONLY,
  LocationMethod.BOTH,
]);

// Work schedule type: { monday: { check_in: "08:00", check_out: "17:00" } | null, ... }
export type DaySchedule = { check_in: string; check_out: string } | null;
export type WorkSchedule = Record<string, DaySchedule>;

export const branches = pgTable('branches', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  address: text('address'),
  latitude: real('latitude'),
  longitude: real('longitude'),
  geofenceRadius: real('geofence_radius').default(100), // meters
  locationMethod: locationMethodEnum('location_method')
    .notNull()
    .default(LocationMethod.WIFI_ONLY),
  workSchedule: jsonb('work_schedule').$type<WorkSchedule>().notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const branchWifiConfigs = pgTable('branch_wifi_configs', {
  id: text('id').primaryKey(),
  branchId: text('branch_id')
    .notNull()
    .references(() => branches.id, { onDelete: 'cascade' }),
  ssid: text('ssid').notNull(),
  bssid: text('bssid'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
