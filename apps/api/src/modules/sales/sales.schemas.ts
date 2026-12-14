import { SaleStatus, VoidRequestStatus, VoidRequestType } from '@prisma/client';
import { z } from 'zod';
import { paginationSchema } from '../../common/schemas';

export const MAX_LINE_QTY = 10_000;
const productId = z.number().int().positive();
const quantity = z.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(MAX_LINE_QTY);

/**
 * PATCH /sales/{id} (FR-16, FR-17, FR-20): one action per request.
 *  ADD_ITEM / SET_QUANTITY / REMOVE_ITEM / CLEAR_ITEMS  — cart edits (OPEN sales only)
 *  APPLY_ID_DISCOUNT / APPLY_CODE / REMOVE_DISCOUNT     — one discount per sale
 *  HOLD / RESUME / CANCEL                               — sale lifecycle
 */
export const updateSaleSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('ADD_ITEM'), productId, quantity: quantity.default(1) }),
  z.object({ action: z.literal('SET_QUANTITY'), productId, quantity }),
  z.object({ action: z.literal('REMOVE_ITEM'), productId }),
  z.object({ action: z.literal('CLEAR_ITEMS') }),
  z.object({
    action: z.literal('APPLY_ID_DISCOUNT'),
    discountType: z.enum(['SENIOR_CITIZEN', 'PWD']),
    idNumber: z.string().trim().min(3, 'Enter the ID number').max(50),
  }),
  z.object({ action: z.literal('APPLY_CODE'), code: z.string().trim().toUpperCase().min(2).max(30) }),
  z.object({ action: z.literal('REMOVE_DISCOUNT') }),
  z.object({ action: z.literal('HOLD') }),
  z.object({ action: z.literal('RESUME') }),
  z.object({ action: z.literal('CANCEL') }),
]);
export type UpdateSaleDto = z.infer<typeof updateSaleSchema>;

export const listSalesQuerySchema = paginationSchema.extend({
  status: z.nativeEnum(SaleStatus).optional(),
});
export type ListSalesQuery = z.infer<typeof listSalesQuerySchema>;

export const validateCodeQuerySchema = z.object({ code: z.string().trim().toUpperCase().min(2).max(30) });

// ── FR-21
export const createVoidRequestSchema = z.object({
  type: z.nativeEnum(VoidRequestType),
  reason: z.string().trim().min(3, 'A reason is required').max(255),
});
export type CreateVoidRequestDto = z.infer<typeof createVoidRequestSchema>;

export const decideVoidRequestSchema = z
  .object({ decision: z.enum(['APPROVE', 'REJECT']), note: z.string().trim().max(255).optional() })
  .refine((v) => v.decision === 'APPROVE' || (v.note && v.note.length >= 3), { path: ['note'], message: 'Give a reason when rejecting' });
export type DecideVoidRequestDto = z.infer<typeof decideVoidRequestSchema>;

export const listVoidRequestsQuerySchema = paginationSchema.extend({ status: z.nativeEnum(VoidRequestStatus).optional() });
export type ListVoidRequestsQuery = z.infer<typeof listVoidRequestsQuerySchema>;
