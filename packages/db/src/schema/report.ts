import {
  pgTable,
  text,
  timestamp,
  boolean,
  jsonb,
  pgEnum,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { branches } from './branch';
import {
  ReportPeriodType,
  ReportFormat,
  ReportStatus,
} from '@smart-attendance/shared';

export const reportPeriodTypeEnum = pgEnum('report_period_type', [
  ReportPeriodType.WEEKLY,
  ReportPeriodType.MONTHLY,
  ReportPeriodType.QUARTERLY,
  ReportPeriodType.YEARLY,
]);

export const reportFormatEnum = pgEnum('report_format', [
  ReportFormat.XLSX,
  ReportFormat.PDF,
  ReportFormat.BOTH,
]);

export const reportStatusEnum = pgEnum('report_status', [
  ReportStatus.PENDING,
  ReportStatus.SUCCESS,
  ReportStatus.FAILED,
]);

export type CutoffConfig = {
  day?: number | 'last';
  day_of_week?: string;
  time: string;
};

export const reportSchedules = pgTable('report_schedules', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  periodType: reportPeriodTypeEnum('period_type').notNull(),
  cutoffConfig: jsonb('cutoff_config').$type<CutoffConfig>().notNull(),
  cronExpression: text('cron_expression').notNull(),
  format: reportFormatEnum('format').notNull(),
  recipients: jsonb('recipients').$type<string[]>().notNull(),
  branchId: text('branch_id').references(() => branches.id),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: text('created_by')
    .notNull()
    .references(() => user.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const reportHistory = pgTable('report_history', {
  id: text('id').primaryKey(),
  scheduleId: text('schedule_id').references(() => reportSchedules.id),
  periodStart: timestamp('period_start').notNull(),
  periodEnd: timestamp('period_end').notNull(),
  generatedAt: timestamp('generated_at').notNull().defaultNow(),
  fileUrl: text('file_url'),
  status: reportStatusEnum('status').notNull().default(ReportStatus.PENDING),
  sentTo: jsonb('sent_to').$type<string[]>(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
