import { AdjustmentReason, StockMovementType } from '@prisma/client';
import { z } from 'zod';
import { moneySchema, paginationSchema } from '../../common/schemas';
import { isValidDateString, manilaDateString } from '../../common/utils/dates';

const dateString = z.string().refine(isValidDateString, 'Use the date format YYYY-MM-DD');
const quantity = z.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(1_000_000);

// ── FR-08 stock-in
export const stockInSchema = z.object({
  supplierId: z.number().int().positive(),
  deliveryDate: dateString.refine((d) => d <= manilaDateString(), 'Delivery date cannot be in the future'),
  note: z.string().trim().max(255).optional(),
  items: z
    .array(z.object({ productId: z.number().int().positive(), quantity, unitCost: moneySchema }))
    .min(1, 'Add at least one item')
    .max(200)
    .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, 'Each product can appear only once per delivery'),
});
export type StockInDto = z.infer<typeof stockInSchema>;

// ── FR-09 adjustment
export const adjustmentSchema = z
  .object({
    productId: z.number().int().positive(),
    reason: z.nativeEnum(AdjustmentReason),
    /** Signed change, e.g. -3 for 3 damaged units. Not 0. */
    quantityChange: z.number().int().refine((v) => v !== 0, 'Change cannot be 0').optional(),
    /** For COUNT_CORRECTION only: the quantity counted on the shelf. */
    countedQuantity: z.number().int().min(0).max(1_000_000).optional(),
    note: z.string().trim().min(3, 'A note is required').max(255),
  })
  .refine((v) => (v.quantityChange === undefined) !== (v.countedQuantity === undefined), {
    path: ['quantityChange'],
    message: 'Provide either quantityChange or countedQuantity',
  })
  .refine((v) => v.countedQuantity === undefined || v.reason === AdjustmentReason.COUNT_CORRECTION, {
    path: ['countedQuantity'],
    message: 'countedQuantity can only be used with reason COUNT_CORRECTION',
  })
  .refine((v) => v.reason === AdjustmentReason.COUNT_CORRECTION || (v.quantityChange ?? 0) < 0, {
    path: ['quantityChange'],
    message: 'Damaged, expired or lost items must reduce stock (use a negative quantity)',
  });
export type AdjustmentDto = z.infer<typeof adjustmentSchema>;

// ── FR-11 levels
export const STOCK_STATUSES = ['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'] as const;
export const levelsQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  status: z.enum(STOCK_STATUSES).optional(),
});
export type LevelsQuery = z.infer<typeof levelsQuerySchema>;

// ── FR-12 movements
export const movementsQuerySchema = paginationSchema
  .extend({
    productId: z.coerce.number().int().positive().optional(),
    type: z.nativeEnum(StockMovementType).optional(),
    from: dateString.optional(),
    to: dateString.optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { path: ['to'], message: '"to" must be on or after "from"' });
export type MovementsQuery = z.infer<typeof movementsQuerySchema>;
