import { z } from 'zod';
import { DevicePlatform } from '../enums';

export const bindDeviceSchema = z.object({
  deviceFingerprint: z.string().min(1).max(500),
  deviceName: z.string().min(1).max(255),
  platform: z.nativeEnum(DevicePlatform),
});

export type BindDeviceInput = z.infer<typeof bindDeviceSchema>;
