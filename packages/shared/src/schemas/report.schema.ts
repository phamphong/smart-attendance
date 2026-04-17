import { z } from 'zod';
import { ReportPeriodType, ReportFormat } from '../enums';

export const createReportScheduleSchema = z.object({
  name: z.string().min(1).max(255),
  periodType: z.nativeEnum(ReportPeriodType),
  cutoffConfig: z.object({
    day: z.union([z.number().int().min(1).max(31), z.literal('last')]).optional(),
    day_of_week: z.string().optional(),
    time: z.string().regex(/^\d{2}:\d{2}$/),
  }),
  format: z.nativeEnum(ReportFormat),
  recipients: z.array(z.string().email()),
  branchId: z.string().optional(), // null = system-wide
});

export const updateReportScheduleSchema = createReportScheduleSchema.partial();

export const generateReportSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  branchId: z.string().optional(),
  format: z.nativeEnum(ReportFormat),
});

export type CreateReportScheduleInput = z.infer<typeof createReportScheduleSchema>;
export type UpdateReportScheduleInput = z.infer<typeof updateReportScheduleSchema>;
export type GenerateReportInput = z.infer<typeof generateReportSchema>;
