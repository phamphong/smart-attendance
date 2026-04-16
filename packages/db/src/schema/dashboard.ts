import {
  pgTable,
  text,
  timestamp,
  jsonb,
  pgEnum,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { DashboardBreakpoint } from '@smart-attendance/shared';

export const dashboardBreakpointEnum = pgEnum('dashboard_breakpoint', [
  DashboardBreakpoint.LG,
  DashboardBreakpoint.MD,
  DashboardBreakpoint.SM,
]);

export const dashboardLayouts = pgTable('dashboard_layouts', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  layoutData: jsonb('layout_data').notNull(),
  breakpoint: dashboardBreakpointEnum('breakpoint').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});
