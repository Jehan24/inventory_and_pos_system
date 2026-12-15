import { z } from 'zod';
import { moneySchema } from '../../common/schemas';

export const openShiftSchema = z.object({
  openingCash: moneySchema,
});
export type OpenShiftDto = z.infer<typeof openShiftSchema>;

export const closeShiftSchema = z.object({
  countedCash: moneySchema,
});
export type CloseShiftDto = z.infer<typeof closeShiftSchema>;
