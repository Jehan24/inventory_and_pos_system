import { z } from 'zod';
import { boolQuery } from '../../common/schemas';

export const receiptQuerySchema = z.object({
  reprint: boolQuery.optional().default('false'),
});
export type ReceiptQuery = z.infer<typeof receiptQuerySchema>;
