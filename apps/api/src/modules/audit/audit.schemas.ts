import { z } from 'zod';
import { paginationSchema } from '../../common/schemas';
import { isValidDateString } from '../../common/utils/dates';

const dateString = z.string().refine(isValidDateString, 'Date must be YYYY-MM-DD');

export const listAuditLogsQuerySchema = paginationSchema.extend({
  userId: z.coerce.number().int().positive().optional(),
  action: z.string().trim().min(1).max(50).optional(),
  entity: z.string().trim().min(1).max(50).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  from: dateString.optional(),
  to: dateString.optional(),
});
export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;
