import { z } from 'zod';
import { listQuerySchema } from '../common.js';
import { PRINTER_STATUSES, PRINTER_TECHNOLOGIES } from '../enums.js';
import {
  decimal,
  money,
  optionalDecimal,
  optionalIsoDate,
  optionalMoney,
  optionalText,
  requiredText,
} from '../primitives.js';

export const printerSchema = z
  .object({
    name: requiredText(120, 'Nome'),
    manufacturer: optionalText(80),
    model: optionalText(80),
    serialNumber: optionalText(80),
    technology: z.enum(PRINTER_TECHNOLOGIES).default('fdm'),
    acquisitionValue: money(),
    referenceValue: optionalMoney(),
    residualValue: money().default('0'),
    lifespanHours: decimal({ greaterThan: '0', max: '1000000', maxDecimals: 2 }),
    lifetimeMaintenanceCost: money().default('0'),
    /** Consumption in kWh per hour. Either this or powerWatts is required. */
    powerKwhPerHour: optionalDecimal({ max: '100', maxDecimals: 6 }),
    /** Convenience input: average power in watts (150 W = 0,15 kWh/h). */
    powerWatts: optionalDecimal({ max: '100000', maxDecimals: 2 }),
    acquiredOn: optionalIsoDate(),
    notes: optionalText(),
    status: z.enum(PRINTER_STATUSES).default('active'),
  })
  .refine((v) => v.powerKwhPerHour !== null || v.powerWatts !== null, {
    message: 'Informe o consumo em kWh/h ou a potência em watts.',
    path: ['powerKwhPerHour'],
  })
  .refine(
    (v) => {
      const reference = Number(v.referenceValue ?? v.acquisitionValue);
      return Number(v.residualValue) <= reference;
    },
    {
      message: 'O valor residual não pode ser maior que o valor de referência.',
      path: ['residualValue'],
    },
  );
export type PrinterInput = z.input<typeof printerSchema>;

export const printerListQuerySchema = listQuerySchema.extend({
  status: z.enum(PRINTER_STATUSES).optional(),
});
export type PrinterListQuery = z.infer<typeof printerListQuerySchema>;
