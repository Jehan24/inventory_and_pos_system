import { z } from 'zod';
import { boolQuery, nullishText } from '../../common/schemas';

const name = z.string().trim().min(2, 'Name is too short').max(120);
const fields = {
  contactPerson: nullishText(z.string().trim().max(120)),
  phone: nullishText(z.string().trim().max(30)),
  email: nullishText(z.string().trim().email('Invalid email').max(120)),
  address: nullishText(z.string().trim().max(255)),
};

export const createSupplierSchema = z.object({ name, ...fields });
export type CreateSupplierDto = z.infer<typeof createSupplierSchema>;

export const updateSupplierSchema = z
  .object({ name: name.optional(), ...fields, archived: z.boolean().optional() })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Provide at least one field to update' });
export type UpdateSupplierDto = z.infer<typeof updateSupplierSchema>;

export const listSuppliersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  includeArchived: boolQuery.optional(),
});
export type ListSuppliersQuery = z.infer<typeof listSuppliersQuerySchema>;
