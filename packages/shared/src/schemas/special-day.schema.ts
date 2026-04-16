import { z } from 'zod';
import { SpecialDayType, SpecialDayScope, StreakMode } from '../enums';

const customLocationSchema = z
  .object({
    wifiConfigs: z
      .array(z.object({ ssid: z.string(), bssid: z.string().optional() }))
      .optional(),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
    geofenceRadius: z.number().optional(),
    locationMethod: z.string().optional(),
  })
  .optional();

const dayScheduleSchema = z
  .object({
    check_in: z.string().regex(/^\d{2}:\d{2}$/),
    check_out: z.string().regex(/^\d{2}:\d{2}$/),
  })
  .nullable()
  .optional();

// Base object schema (without refinements) so .partial() can be called
const specialDayBaseSchema = z.object({
  type: z.nativeEnum(SpecialDayType),
  scope: z.nativeEnum(SpecialDayScope),
  branchId: z.string().optional(), // required when scope = branch
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // YYYY-MM-DD
  title: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  streakMode: z.nativeEnum(StreakMode).optional(), // only for extra_work
  customSchedule: dayScheduleSchema,
  customLocation: customLocationSchema,
});

export const createSpecialDaySchema = specialDayBaseSchema.refine(
  (data) => {
    if (data.scope === SpecialDayScope.BRANCH && !data.branchId) return false;
    if (data.type === SpecialDayType.EXTRA_WORK && !data.streakMode) return false;
    return true;
  },
  {
    message:
      'branchId required for branch scope; streakMode required for extra_work type',
  },
);

// updateSpecialDaySchema uses the partial of the base object schema
// (cross-field validation is intentionally relaxed for partial updates)
export const updateSpecialDaySchema = specialDayBaseSchema.partial();

export type CreateSpecialDayInput = z.infer<typeof createSpecialDaySchema>;
export type UpdateSpecialDayInput = z.infer<typeof updateSpecialDaySchema>;
