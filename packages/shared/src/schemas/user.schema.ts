import { z } from 'zod';
import { UserRole } from '../enums';

export const updateUserSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  role: z.nativeEnum(UserRole).optional(),
  branchId: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  employeeCode: z.string().max(50).optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;
