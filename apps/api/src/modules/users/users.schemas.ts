import { Role } from '@prisma/client';
import { z } from 'zod';
import { passwordSchema, usernameSchema } from '../../common/schemas';

const roleSchema = z.nativeEnum(Role);

export const createUserSchema = z.object({
  username: usernameSchema,
  fullName: z.string().trim().min(2).max(120),
  role: roleSchema,
  password: passwordSchema,
});
export type CreateUserDto = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    role: roleSchema.optional(),
    isActive: z.boolean().optional(),
    /** Admin password reset: sets a temporary password; the user must change it at next login. */
    resetPassword: passwordSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field to update' });
export type UpdateUserDto = z.infer<typeof updateUserSchema>;

export const listUsersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  role: roleSchema.optional(),
  isActive: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const publicUserSelect = {
  id: true,
  username: true,
  fullName: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
  lastLoginAt: true,
  createdAt: true,
} as const;
