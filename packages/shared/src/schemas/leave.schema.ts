import { z } from 'zod';
import { LeaveType } from '../enums';

export const createLeaveSchema = z.object({
  type: z.nativeEnum(LeaveType),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().max(500).optional(),
}).refine(data => data.startDate <= data.endDate, {
  message: 'startDate must be before or equal to endDate',
});

export type CreateLeaveInput = z.infer<typeof createLeaveSchema>;
