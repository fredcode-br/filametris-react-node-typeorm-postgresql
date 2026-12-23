import { z } from 'zod';
import { listQuerySchema } from '../common.js';
import {
  LABOR_KINDS,
  PACKAGING_SCOPES,
  PRODUCT_FILE_FORMATS,
  PROJECT_ORIGINS,
  PROJECT_STATUSES,
  QUANTITY_SCOPES,
} from '../enums.js';
import {
  isoDate,
  money,
  optionalPercent,
  optionalText,
  optionalUnitCost,
  optionalUrl,
  optionalUuid,
  quantity,
  requiredText,
  unitCost,
  uuid,
} from '../primitives.js';

export const projectPrintSchema = z
  .object({
    printerId: optionalUuid(),
    filamentId: optionalUuid(),
    gramsPerCycle: quantity(),
    minutesPerCycle: quantity({ maxDecimals: 2 }),
    cycles: quantity({ greaterThan: '0', integer: true }),
    /** Manual values (quick calculator or one-off adjustments). Override the registered ones. */
    pricePerGramOverride: optionalUnitCost(),
    powerKwhPerHourOverride: optionalUnitCost(),
    depreciationPerHourOverride: optionalUnitCost(),
    maintenancePerHourOverride: optionalUnitCost(),
  })
  .refine((v) => !!v.filamentId || v.pricePerGramOverride !== null, {
    message: 'Selecione um filamento ou informe o preço por grama.',
    path: ['filamentId'],
  })
  .refine(
    (v) =>
      !!v.printerId ||
      (v.powerKwhPerHourOverride !== null &&
        v.depreciationPerHourOverride !== null &&
        v.maintenancePerHourOverride !== null),
    { message: 'Selecione uma impressora ou informe os custos por hora.', path: ['printerId'] },
  );

export const projectLaborSchema = z.object({
  kind: z.enum(LABOR_KINDS),
  description: optionalText(200),
  minutes: quantity({ maxDecimals: 2 }),
  scope: z.enum(QUANTITY_SCOPES),
});

export const projectSupplySchema = z.object({
  supplyId: uuid(),
  quantity: quantity({ greaterThan: '0' }),
  unitId: uuid(),
  scope: z.enum(QUANTITY_SCOPES),
});

export const projectPackagingSchema = z.object({
  packagingId: uuid(),
  quantity: quantity({ greaterThan: '0' }),
  scope: z.enum(PACKAGING_SCOPES),
});

export const projectAdditionalCostSchema = z.object({
  description: requiredText(200, 'Descrição'),
  unitAmount: money(),
  quantity: quantity({ greaterThan: '0' }),
  scope: z.enum(QUANTITY_SCOPES),
});

export const projectSchema = z.object({
  name: requiredText(160, 'Nome do projeto'),
  productId: optionalUuid(),
  commercialUnits: z.coerce
    .number()
    .int('Informe um número inteiro.')
    .min(1, 'Mínimo 1.')
    .max(1_000_000),
  physicalPieces: z.coerce
    .number()
    .int('Informe um número inteiro.')
    .min(1, 'Mínimo 1.')
    .max(10_000_000),
  unitsPerOrder: z.coerce
    .number()
    .int('Informe um número inteiro.')
    .min(1, 'Mínimo 1.')
    .max(100_000)
    .default(1),
  projectDate: isoDate(),
  notes: optionalText(4000),
  primaryProfileId: optionalUuid(),
  failureRatePct: optionalPercent({ max: '99' }),
  laborCostPerHour: optionalUnitCost(),
  energyCostPerKwh: optionalUnitCost(),
  marginPct: optionalPercent({ lessThan: '100' }),
  origin: z.enum(PROJECT_ORIGINS).default('manual'),
  prints: z.array(projectPrintSchema).max(50).default([]),
  labor: z.array(projectLaborSchema).max(50).default([]),
  supplies: z.array(projectSupplySchema).max(100).default([]),
  packagings: z.array(projectPackagingSchema).max(20).default([]),
  additionalCosts: z.array(projectAdditionalCostSchema).max(50).default([]),
});
export type ProjectInput = z.input<typeof projectSchema>;
export type ProjectData = z.output<typeof projectSchema>;

export const projectListQuerySchema = listQuerySchema.extend({
  status: z.enum(PROJECT_STATUSES).optional(),
  productId: z.uuid().optional(),
  from: isoDate().optional(),
  to: isoDate().optional(),
});
export type ProjectListQuery = z.infer<typeof projectListQuerySchema>;

export const priceSimulationSchema = z.object({
  profileId: uuid(),
  unitPrice: unitCost(),
});
export type PriceSimulationInput = z.input<typeof priceSimulationSchema>;

/** Print file attached to a project (STL, 3MF, G-code…), by upload or link. */
export const projectFileSchema = z
  .object({
    name: requiredText(120, 'Nome'),
    description: optionalText(1000),
    format: z.enum(PRODUCT_FILE_FORMATS),
    fileId: optionalUuid(),
    externalUrl: optionalUrl(),
  })
  .refine((v) => !!v.fileId || !!v.externalUrl, {
    message: 'Envie um arquivo ou informe um link externo.',
    path: ['externalUrl'],
  });
export type ProjectFileInput = z.input<typeof projectFileSchema>;
