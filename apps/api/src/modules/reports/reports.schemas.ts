import { z } from 'zod';
import { isValidDateString } from '../../common/utils/dates';

const dateString = z.string().refine(isValidDateString, 'Date must be YYYY-MM-DD');

export const reportFormatSchema = z.enum(['json', 'csv', 'pdf']).default('json');
export type ReportFormat = z.infer<typeof reportFormatSchema>;

export const dailySalesQuerySchema = z.object({
  date: dateString.optional(),
  format: reportFormatSchema,
});
export type DailySalesQuery = z.infer<typeof dailySalesQuerySchema>;

export const inventoryReportQuerySchema = z
  .object({
    from: dateString.optional(),
    to: dateString.optional(),
    format: reportFormatSchema,
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    path: ['to'],
    message: '`to` date must be on or after `from` date',
  });
export type InventoryReportQuery = z.infer<typeof inventoryReportQuerySchema>;

export const topProductsQuerySchema = z
  .object({
    from: dateString.optional(),
    to: dateString.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(10),
    format: reportFormatSchema,
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    path: ['to'],
    message: '`to` date must be on or after `from` date',
  });
export type TopProductsQuery = z.infer<typeof topProductsQuerySchema>;
