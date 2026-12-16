import { z } from 'zod';
import { UNIT_DIMENSIONS } from '../enums.js';
import { decimal, requiredText } from '../primitives.js';

export const unitSchema = z
  .object({
    code: requiredText(16, 'Sigla').regex(
      /^[\p{L}\p{N}_.\-/² ]+$/u,
      'Use letras, números ou . - /',
    ),
    name: requiredText(60, 'Nome'),
    dimension: z.enum(UNIT_DIMENSIONS),
    factorToBase: decimal({ greaterThan: '0', maxDecimals: 10 }).default('1'),
  })
  .refine((v) => v.dimension !== 'custom' || v.factorToBase === '1', {
    message: 'Unidades personalizadas sem dimensão usam fator 1.',
    path: ['factorToBase'],
  });
export type UnitInput = z.input<typeof unitSchema>;
