import { z } from 'zod';
import { listQuerySchema } from '../common.js';
import {
  decimal,
  hexColor,
  isoDate,
  money,
  optionalDecimal,
  optionalText,
  optionalUnitCost,
  optionalUrl,
  quantity,
  requiredText,
  uuid,
} from '../primitives.js';

export const filamentMaterialSchema = z.object({
  name: requiredText(40, 'Nome'),
  defaultDensity: optionalDecimal({ greaterThan: '0', max: '20', maxDecimals: 4 }),
});
export type FilamentMaterialInput = z.input<typeof filamentMaterialSchema>;

const temp = () => optionalDecimal({ max: '600', maxDecimals: 1 });

export const filamentSchema = z
  .object({
    name: requiredText(120, 'Nome'),
    manufacturer: optionalText(80),
    brand: optionalText(80),
    materialId: uuid(),
    colorName: optionalText(60),
    colorHex: hexColor(),
    diameterMm: decimal({ greaterThan: '0', max: '10', maxDecimals: 3 }),
    spoolPrice: money(),
    netWeightKg: decimal({ greaterThan: '0', max: '100', maxDecimals: 4 }),
    density: optionalDecimal({ greaterThan: '0', max: '20', maxDecimals: 4 }),
    nozzleTempMin: temp(),
    nozzleTempMax: temp(),
    bedTempMin: temp(),
    bedTempMax: temp(),
    manualLengthM: optionalDecimal({ greaterThan: '0', max: '100000', maxDecimals: 2 }),
    manualPricePerKg: optionalUnitCost(),
    supplierName: optionalText(120),
    purchaseUrl: optionalUrl(),
    notes: optionalText(),
  })
  .refine(
    (v) =>
      !v.nozzleTempMin || !v.nozzleTempMax || Number(v.nozzleTempMin) <= Number(v.nozzleTempMax),
    {
      message: 'A temperatura mínima do bico não pode ser maior que a máxima.',
      path: ['nozzleTempMax'],
    },
  )
  .refine((v) => !v.bedTempMin || !v.bedTempMax || Number(v.bedTempMin) <= Number(v.bedTempMax), {
    message: 'A temperatura mínima da mesa não pode ser maior que a máxima.',
    path: ['bedTempMax'],
  });
export type FilamentInput = z.input<typeof filamentSchema>;

export const filamentPurchaseSchema = z.object({
  purchasedOn: isoDate(),
  spoolCount: quantity({ greaterThan: '0', integer: true }),
  totalNetWeightKg: decimal({ greaterThan: '0', max: '100000', maxDecimals: 4 }),
  totalAmount: money(),
  shippingAmount: money().default('0'),
  supplierName: optionalText(120),
  notes: optionalText(),
});
export type FilamentPurchaseInput = z.input<typeof filamentPurchaseSchema>;

export const filamentListQuerySchema = listQuerySchema.extend({
  materialId: z.uuid().optional(),
});
export type FilamentListQuery = z.infer<typeof filamentListQuerySchema>;
