import { z } from 'zod';
import { moneySchema } from '../../common/schemas';

export const createPaymentSchema = z.discriminatedUnion('method', [
  z.object({
    method: z.literal('CASH'),
    tendered: moneySchema,
  }),
  z.object({ method: z.literal('EWALLET') }),
  z.object({ method: z.literal('CARD') }),
]);
export type CreatePaymentDto = z.infer<typeof createPaymentSchema>;

export const simulatePaymentSchema = z.object({
  status: z.enum(['PAID', 'FAILED']),
  reason: z.string().trim().max(255).optional(),
});
export type SimulatePaymentDto = z.infer<typeof simulatePaymentSchema>;

export const webhookBodySchema = z.record(z.unknown());
