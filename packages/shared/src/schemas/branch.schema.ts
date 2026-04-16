import { z } from 'zod';
import { LocationMethod } from '../enums';

const dayScheduleSchema = z
  .object({
    check_in: z.string().regex(/^\d{2}:\d{2}$/),
    check_out: z.string().regex(/^\d{2}:\d{2}$/),
  })
  .nullable();

export const workScheduleSchema = z.object({
  monday: dayScheduleSchema,
  tuesday: dayScheduleSchema,
  wednesday: dayScheduleSchema,
  thursday: dayScheduleSchema,
  friday: dayScheduleSchema,
  saturday: dayScheduleSchema,
  sunday: dayScheduleSchema,
});

export const createBranchSchema = z.object({
  name: z.string().min(1).max(255),
  address: z.string().max(500).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  geofenceRadius: z.number().min(10).max(5000).default(100),
  locationMethod: z.nativeEnum(LocationMethod).default(LocationMethod.WIFI_ONLY),
  workSchedule: workScheduleSchema,
});

export const updateBranchSchema = createBranchSchema.partial();

export const addWifiConfigSchema = z.object({
  ssid: z.string().min(1).max(255),
  bssid: z.string().max(50).optional(),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
export type WorkScheduleInput = z.infer<typeof workScheduleSchema>;
export type AddWifiConfigInput = z.infer<typeof addWifiConfigSchema>;
