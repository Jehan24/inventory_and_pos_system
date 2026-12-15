import { z } from 'zod';
import { nullishText } from '../../common/schemas';

export const updateSettingsSchema = z
  .object({
    storeName: z.string().trim().min(2, 'Store name must be at least 2 characters').max(120).optional(),
    vatRate: z
      .number()
      .finite()
      .min(0, 'VAT rate must be 0 or more')
      .max(100, 'VAT rate cannot exceed 100%')
      .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'At most 2 decimal places')
      .optional(),
    defaultReorderLevel: z.number().int().min(0).max(100_000).optional(),
    smsAlertNumber: nullishText(
      z.string().trim().regex(/^[+\d][\d\s-]{6,19}$/, 'Enter a valid mobile number (e.g. 09171234567)'),
    ).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one setting to update' });

export type UpdateSettingsDto = z.infer<typeof updateSettingsSchema>;
