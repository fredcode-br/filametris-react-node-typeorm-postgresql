import { z } from 'zod';
import { listQuerySchema } from '../common.js';
import { optionalText } from '../primitives.js';
import { MAX_STOCK } from './products.js';

/** in/out add or remove units; set replaces the balance (stock count). */
export const STOCK_ADJUST_MODES = ['in', 'out', 'set'] as const;

export const stockAdjustSchema = z
  .object({
    mode: z.enum(STOCK_ADJUST_MODES),
    quantity: z.coerce
      .number({ error: 'Informe um número inteiro.' })
      .int('Informe um número inteiro.')
      .min(0, 'O valor não pode ser negativo.')
      .max(MAX_STOCK, `O valor máximo é ${MAX_STOCK}.`),
    notes: optionalText(300),
  })
  .refine((v) => v.mode === 'set' || v.quantity > 0, {
    message: 'Informe uma quantidade maior que zero.',
    path: ['quantity'],
  });
export type StockAdjustInput = z.input<typeof stockAdjustSchema>;

export const stockMovementListQuerySchema = listQuerySchema.pick({ page: true, pageSize: true });
export type StockMovementListQuery = z.infer<typeof stockMovementListQuerySchema>;
