import { z } from 'zod';
import { listQuerySchema } from '../common.js';
import { PRINT_JOB_STATUSES } from '../enums.js';
import { booleanish, isoDate, optionalText, optionalUuid } from '../primitives.js';
import { MAX_STOCK } from './products.js';

const emptyToNull = (v: unknown) => (v === '' || v === undefined ? null : v);

export const printJobSchema = z
  .object({
    projectId: z.uuid({ error: 'Selecione o projeto.' }),
    printerId: optionalUuid(),
    status: z.enum(PRINT_JOB_STATUSES),
    /** Good pieces that came out of the print. Only for finished prints. */
    producedPieces: z.preprocess(
      emptyToNull,
      z.coerce
        .number({ error: 'Informe um número inteiro.' })
        .int('Informe um número inteiro.')
        .min(1, 'Mínimo 1. Se nada deu certo, marque como Falhou.')
        .max(MAX_STOCK, `O valor máximo é ${MAX_STOCK}.`)
        .nullable(),
    ),
    /** ISO date-time with offset. Empty = now. */
    startedAt: z.preprocess(
      emptyToNull,
      z.iso.datetime({ offset: true, error: 'Informe uma data válida.' }).nullable(),
    ),
    notes: optionalText(1000),
  })
  .refine((v) => v.status !== 'done' || v.producedPieces !== null, {
    message: 'Informe quantas peças resultaram.',
    path: ['producedPieces'],
  })
  .transform((v) => ({ ...v, producedPieces: v.status === 'done' ? v.producedPieces : null }));
export type PrintJobInput = z.input<typeof printJobSchema>;

export const printJobPostStockSchema = z.object({
  /** Units that enter the stock (pieces ÷ pieces per unit by default). */
  units: z.coerce
    .number({ error: 'Informe um número inteiro.' })
    .int('Informe um número inteiro.')
    .min(1, 'Mínimo 1.')
    .max(MAX_STOCK)
    .optional(),
});
export type PrintJobPostStockInput = z.input<typeof printJobPostStockSchema>;

export const printJobListQuerySchema = listQuerySchema.extend({
  status: z.enum(PRINT_JOB_STATUSES).optional(),
  projectId: z.uuid().optional(),
  /** Finished prints not yet added to the stock. */
  pendingStock: booleanish().optional(),
  from: isoDate().optional(),
  to: isoDate().optional(),
});
export type PrintJobListQuery = z.infer<typeof printJobListQuerySchema>;
