import { DiscountKind } from '@prisma/client';
import { z } from 'zod';
import { moneySchema, nullishText } from '../../common/schemas';

const codeField = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{2,30}$/, 'Code must be 2-30 characters: letters, numbers, _ or -');

export const createDiscountCodeSchema = z
  .object({
    code: codeField,
    description: nullishText(z.string().trim().max(120)).optional(),
    kind: z.nativeEnum(DiscountKind),
    value: moneySchema.refine((v) => v > 0, 'Value must be greater than 0'),
    active: z.boolean().default(true),
  })
  .refine((v) => v.kind !== DiscountKind.PERCENT || v.value <= 100, {
    path: ['value'],
    message: 'Percentage discount cannot exceed 100%',
  });
export type CreateDiscountCodeDto = z.infer<typeof createDiscountCodeSchema>;

export const updateDiscountCodeSchema = z
  .object({
    description: nullishText(z.string().trim().max(120)).optional(),
    kind: z.nativeEnum(DiscountKind).optional(),
    value: moneySchema.refine((v) => v > 0, 'Value must be greater than 0').optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one field to update' });
export type UpdateDiscountCodeDto = z.infer<typeof updateDiscountCodeSchema>;
