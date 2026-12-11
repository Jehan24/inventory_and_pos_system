import { z } from 'zod';
import { boolQuery, moneySchema, nullishText, paginationSchema } from '../../common/schemas';

export const barcodeSchema = z
  .string()
  .trim()
  .regex(/^\d{8,14}$/, 'Barcode must be 8 to 14 digits (EAN-8, UPC-A, EAN-13, ITF-14)');

const skuSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9._-]{1,50}$/, 'SKU may contain letters, numbers, . _ - (max 50)');

const name = z.string().trim().min(2, 'Name is too short').max(160);
const unit = z.string().trim().min(1, 'Unit is required').max(20);
const sellingPrice = moneySchema.refine((v) => v > 0, 'Selling price must be greater than 0');
const reorderLevel = z.number().int().min(0).max(1_000_000);

export const createProductSchema = z
  .object({
    name,
    barcode: nullishText(barcodeSchema),
    sku: nullishText(skuSchema),
    brand: nullishText(z.string().trim().max(100)),
    size: nullishText(z.string().trim().max(60)),
    categoryId: z.number().int().positive(),
    supplierId: z.number().int().positive().nullish(),
    unit,
    costPrice: moneySchema,
    sellingPrice,
    reorderLevel: reorderLevel.optional(),
  })
  .refine((v) => !!v.barcode || !!v.sku, { path: ['barcode'], message: 'Provide a barcode or an SKU' });
export type CreateProductDto = z.infer<typeof createProductSchema>;

export const updateProductSchema = z
  .object({
    name: name.optional(),
    barcode: nullishText(barcodeSchema),
    sku: nullishText(skuSchema),
    brand: nullishText(z.string().trim().max(100)),
    size: nullishText(z.string().trim().max(60)),
    categoryId: z.number().int().positive().optional(),
    supplierId: z.number().int().positive().nullish(),
    unit: unit.optional(),
    costPrice: moneySchema.optional(),
    sellingPrice: sellingPrice.optional(),
    reorderLevel: reorderLevel.optional(),
    /** true = archive, false = restore */
    archived: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field to update' });
export type UpdateProductDto = z.infer<typeof updateProductSchema>;

export const listProductsQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  barcode: z.string().trim().max(32).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  supplierId: z.coerce.number().int().positive().optional(),
  includeArchived: boolQuery.optional(),
});
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
