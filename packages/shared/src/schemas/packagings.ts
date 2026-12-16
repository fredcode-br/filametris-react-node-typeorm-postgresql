import { z } from 'zod';
import { optionalDecimal, optionalText, quantity, requiredText, uuid } from '../primitives.js';

const dim = () => optionalDecimal({ greaterThan: '0', max: '100000', maxDecimals: 2 });

export const packagingItemSchema = z.object({
  supplyId: uuid(),
  quantity: quantity({ greaterThan: '0' }),
  unitId: uuid(),
});

export const packagingSchema = z
  .object({
    name: requiredText(120, 'Nome'),
    description: optionalText(),
    lengthCm: dim(),
    widthCm: dim(),
    heightCm: dim(),
    weightG: dim(),
    notes: optionalText(),
    items: z.array(packagingItemSchema).max(50, 'Máximo de 50 insumos.').default([]),
  })
  .refine((v) => new Set(v.items.map((i) => i.supplyId)).size === v.items.length, {
    message: 'Cada insumo pode aparecer só uma vez na embalagem.',
    path: ['items'],
  });
export type PackagingInput = z.input<typeof packagingSchema>;
