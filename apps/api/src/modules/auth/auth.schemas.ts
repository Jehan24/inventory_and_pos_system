import { z } from 'zod';
import { passwordSchema, usernameSchema } from '../../common/schemas';

export const loginSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1, 'Password is required').max(72),
});
export type LoginDto = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: passwordSchema,
});
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;
