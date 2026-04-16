import { z } from 'zod';
import { NotificationType } from '../enums';

export const updatePreferenceSchema = z.object({
  type: z.nativeEnum(NotificationType),
  pushEnabled: z.boolean().optional(),
  inAppEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
});

export type UpdatePreferenceInput = z.infer<typeof updatePreferenceSchema>;
