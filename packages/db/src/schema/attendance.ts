import {
  pgTable,
  text,
  timestamp,
  boolean,
  real,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { branches } from './branch';
import { AttendanceStatus, CheckMethod } from '@smart-attendance/shared';

export const attendanceStatusEnum = pgEnum('attendance_status', [
  AttendanceStatus.ON_TIME,
  AttendanceStatus.LATE,
  AttendanceStatus.EARLY_LEAVE,
  AttendanceStatus.ABSENT,
]);

export const checkMethodEnum = pgEnum('check_method', [
  CheckMethod.WIFI,
  CheckMethod.GPS,
]);

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    branchId: text('branch_id')
      .notNull()
      .references(() => branches.id),
    checkInAt: timestamp('check_in_at').notNull(),
    checkOutAt: timestamp('check_out_at'),
    checkInMethod: checkMethodEnum('check_in_method').notNull(),
    checkOutMethod: checkMethodEnum('check_out_method'),
    status: attendanceStatusEnum('status').notNull(),
    isManual: boolean('is_manual').notNull().default(false),
    manualReason: text('manual_reason'),
    deviceFingerprint: text('device_fingerprint'),
    wifiSsid: text('wifi_ssid'),
    latitude: real('latitude'),
    longitude: real('longitude'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    index('attendance_user_checkin_idx').on(table.userId, table.checkInAt),
    index('attendance_branch_checkin_idx').on(table.branchId, table.checkInAt),
    index('attendance_checkin_idx').on(table.checkInAt),
  ],
);
