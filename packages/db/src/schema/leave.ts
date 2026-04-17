import {
  pgTable,
  text,
  timestamp,
  date,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { LeaveType, LeaveStatus } from '@smart-attendance/shared';

export const leaveTypeEnum = pgEnum('leave_type', [
  LeaveType.ANNUAL,
  LeaveType.SICK,
  LeaveType.PERSONAL,
  LeaveType.UNPAID,
]);

export const leaveStatusEnum = pgEnum('leave_status', [
  LeaveStatus.PENDING,
  LeaveStatus.APPROVED,
  LeaveStatus.REJECTED,
]);

export const leaveRequests = pgTable(
  'leave_requests',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: leaveTypeEnum('type').notNull(),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    reason: text('reason'),
    status: leaveStatusEnum('status').notNull().default(LeaveStatus.PENDING),
    approvedBy: text('approved_by').references(() => user.id),
    approvedAt: timestamp('approved_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('leave_user_status_idx').on(table.userId, table.status),
  ],
);
