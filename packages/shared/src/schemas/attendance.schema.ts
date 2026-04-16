import { z } from 'zod';
import { CheckMethod } from '../enums';

export const checkInSchema = z.object({
  branchId: z.string().min(1),
  method: z.nativeEnum(CheckMethod),
  deviceFingerprint: z.string().min(1),
  wifiSsid: z.string().optional(),    // required if method = wifi
  wifiBssid: z.string().optional(),
  latitude: z.number().optional(),     // required if method = gps
  longitude: z.number().optional(),
});

export const checkOutSchema = z.object({
  method: z.nativeEnum(CheckMethod),
  deviceFingerprint: z.string().min(1),
  wifiSsid: z.string().optional(),
  wifiBssid: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

export const manualAttendanceSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkInTime: z.string().regex(/^\d{2}:\d{2}$/),
  checkOutTime: z.string().regex(/^\d{2}:\d{2}$/),
  reason: z.string().min(1).max(500),
});

export type CheckInInput = z.infer<typeof checkInSchema>;
export type CheckOutInput = z.infer<typeof checkOutSchema>;
export type ManualAttendanceInput = z.infer<typeof manualAttendanceSchema>;
