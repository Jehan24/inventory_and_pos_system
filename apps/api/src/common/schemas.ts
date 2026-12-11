import { z } from 'zod';

/** bcrypt only uses the first 72 bytes, so cap the length. */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,50}$/, 'Username must be 3-50 characters: letters, numbers, . _ -');

/** Money in JSON requests is a number with at most 2 decimals (stored as DECIMAL(12,2)). */
export const moneySchema = z
  .number()
  .finite()
  .min(0, 'Must be 0 or more')
  .max(9_999_999.99, 'Amount is too large')
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'At most 2 decimal places');

/** Treats "" as null, so forms can clear optional fields. */
export const nullishText = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v), schema.nullish());

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const boolQuery = z.enum(['true', 'false']).transform((v) => v === 'true');
