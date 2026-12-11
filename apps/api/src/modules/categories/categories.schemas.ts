import { z } from 'zod';
import { boolQuery } from '../../common/schemas';

const name = z.string().trim().min(2, 'Name is too short').max(80);

export const createCategorySchema = z.object({ name });
export type CreateCategoryDto = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z
  .object({ name: name.optional(), archived: z.boolean().optional() })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field to update' });
export type UpdateCategoryDto = z.infer<typeof updateCategorySchema>;

export const listCategoriesQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  includeArchived: boolQuery.optional(),
});
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
