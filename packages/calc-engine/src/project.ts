import { D, type Decimal, type DecimalLike, ONE, pct, str, sum } from './decimal.js';
import { CalcError } from './errors.js';
import { assertInteger, assertNonNegative, assertPercent, assertPositive } from './guards.js';
import { type UnitRef, convertQuantity } from './units.js';

/** How a quantity typed in a project line relates to the batch. */
export const QUANTITY_SCOPES = ['batch', 'unit', 'piece'] as const;
export type QuantityScope = (typeof QUANTITY_SCOPES)[number];
export const PACKAGING_SCOPES = ['batch', 'unit'] as const;
export type PackagingScope = (typeof PACKAGING_SCOPES)[number];

export const LABOR_KINDS = [
  'setup',
  'removal',
  'finishing',
  'assembly',
  'packing',
  'other',
] as const;
export type LaborKind = (typeof LABOR_KINDS)[number];

/** Highest accepted failure rate (exclusive of 100%, which would divide by zero). */
export const MAX_FAILURE_RATE_PCT = '99';

export interface ProjectPrintInput {
  label?: string;
  /** Values are always per print cycle. */
  gramsPerCycle: DecimalLike;
  minutesPerCycle: DecimalLike;
  cycles: DecimalLike;
  pricePerGram: DecimalLike;
  powerKwhPerHour: DecimalLike;
  depreciationPerHour: DecimalLike;
  maintenancePerHour: DecimalLike;
}

export interface ProjectLaborInput {
  kind: LaborKind;
  description?: string;
  minutes: DecimalLike;
  scope: QuantityScope;
}

export interface ProjectSupplyInput {
  label?: string;
  quantity: DecimalLike;
  /** Unit in which `quantity` was typed. Defaults to `supplyUnit`. */
  unit?: UnitRef;
  supplyUnit: UnitRef;
  /** Cost per one `supplyUnit`. */
  unitCost: DecimalLike;
  scope: QuantityScope;
}

export interface ProjectPackagingInput {
  label?: string;
  quantity: DecimalLike;
  unitCost: DecimalLike;
  scope: PackagingScope;
}

export interface ProjectAdditionalCostInput {
  description: string;
  unitAmount: DecimalLike;
  quantity: DecimalLike;
  scope: QuantityScope;
}

export interface ProjectCostInput {
  /** Unidades comerciais produzidas no lote (≥ 1, inteiro). */
  commercialUnits: DecimalLike;
  /** Peças físicas produzidas no lote (≥ 1, inteiro). */
  physicalPieces: DecimalLike;
  energyCostPerKwh: DecimalLike;
  laborCostPerHour: DecimalLike;
  failureRatePct: DecimalLike;
  prints: readonly ProjectPrintInput[];
  labor?: readonly ProjectLaborInput[];
  supplies?: readonly ProjectSupplyInput[];
  packagings?: readonly ProjectPackagingInput[];
  additionalCosts?: readonly ProjectAdditionalCostInput[];
}

export interface PrintLineResult {
  label?: string;
  totalGrams: string;
  totalHours: string;
  filamentCost: string;
  energyCost: string;
  depreciationCost: string;
  maintenanceCost: string;
  subtotal: string;
}

export interface QuantityLineResult {
  label?: string;
  batchQuantity: string;
  unitCost: string;
  totalCost: string;
}

export interface LaborLineResult {
  kind: LaborKind;
  description?: string;
  batchMinutes: string;
  totalCost: string;
}

export interface ProjectCostResult {
  commercialUnits: string;
  physicalPieces: string;
  failureRatePct: string;
  totals: {
    filamentGrams: string;
    printHours: string;
    laborHours: string;
  };
  costs: {
    filament: string;
    energy: string;
    depreciation: string;
    maintenance: string;
    labor: string;
    supplies: string;
    packaging: string;
    additional: string;
    /** Filamento + energia + depreciação + manutenção. */
    printSubtotal: string;
    /** Subtotal de impressão / (1 − taxa de falha). */
    expectedPrintCost: string;
    /** Custo esperado de impressão − subtotal de impressão. */
    failure: string;
    /** Soma de todos os custos antes do custo de falhas. */
    subtotal: string;
    /** Subtotal + custo estimado de falhas. */
    total: string;
    perPiece: string;
    perUnit: string;
  };
  lines: {
    prints: PrintLineResult[];
    labor: LaborLineResult[];
    supplies: QuantityLineResult[];
    packagings: QuantityLineResult[];
    additionalCosts: QuantityLineResult[];
  };
}

function scopeMultiplier(scope: QuantityScope, units: Decimal, pieces: Decimal): Decimal {
  switch (scope) {
    case 'batch':
      return ONE;
    case 'unit':
      return units;
    case 'piece':
      return pieces;
    default:
      throw new CalcError('INVALID_INPUT', 'Base de quantidade inválida.', 'scope');
  }
}

/** Custo de produção de um lote. All results are full-precision decimal strings. */
export function calculateProjectCost(input: ProjectCostInput): ProjectCostResult {
  const units = assertInteger(
    assertPositive(D(input.commercialUnits), 'commercialUnits', 'Unidades comerciais'),
    'commercialUnits',
    'Unidades comerciais',
  );
  const pieces = assertInteger(
    assertPositive(D(input.physicalPieces), 'physicalPieces', 'Peças físicas'),
    'physicalPieces',
    'Peças físicas',
  );
  const tariff = assertNonNegative(
    D(input.energyCostPerKwh),
    'energyCostPerKwh',
    'Tarifa de energia',
  );
  const laborRate = assertNonNegative(
    D(input.laborCostPerHour),
    'laborCostPerHour',
    'Custo de mão de obra',
  );
  const failurePct = assertPercent(
    D(input.failureRatePct, 0),
    'failureRatePct',
    'Taxa de falha',
    D(MAX_FAILURE_RATE_PCT),
  );
  const failureRate = pct(failurePct);

  const printLines = input.prints.map((p, i) => {
    const field = `prints.${i}`;
    const grams = assertNonNegative(
      D(p.gramsPerCycle),
      `${field}.gramsPerCycle`,
      'Gramatura por ciclo',
    );
    const minutes = assertNonNegative(
      D(p.minutesPerCycle),
      `${field}.minutesPerCycle`,
      'Tempo por ciclo',
    );
    const cycles = assertInteger(
      assertPositive(D(p.cycles), `${field}.cycles`, 'Ciclos'),
      `${field}.cycles`,
      'Ciclos',
    );
    const totalGrams = grams.times(cycles);
    const totalHours = minutes.times(cycles).div(60);
    const filament = totalGrams.times(
      assertNonNegative(D(p.pricePerGram), `${field}.pricePerGram`, 'Preço por grama'),
    );
    const energy = totalHours
      .times(
        assertNonNegative(D(p.powerKwhPerHour), `${field}.powerKwhPerHour`, 'Consumo de energia'),
      )
      .times(tariff);
    const depreciation = totalHours.times(
      assertNonNegative(
        D(p.depreciationPerHour),
        `${field}.depreciationPerHour`,
        'Depreciação por hora',
      ),
    );
    const maintenance = totalHours.times(
      assertNonNegative(
        D(p.maintenancePerHour),
        `${field}.maintenancePerHour`,
        'Manutenção por hora',
      ),
    );
    return { label: p.label, totalGrams, totalHours, filament, energy, depreciation, maintenance };
  });

  const laborLines = (input.labor ?? []).map((l, i) => {
    const minutes = assertNonNegative(D(l.minutes), `labor.${i}.minutes`, 'Tempo de trabalho');
    const batchMinutes = minutes.times(scopeMultiplier(l.scope, units, pieces));
    return {
      kind: l.kind,
      description: l.description,
      batchMinutes,
      cost: batchMinutes.div(60).times(laborRate),
    };
  });

  const supplyLines = (input.supplies ?? []).map((s, i) => {
    const typed = assertNonNegative(
      D(s.quantity),
      `supplies.${i}.quantity`,
      'Quantidade do insumo',
    );
    const inSupplyUnit = s.unit ? convertQuantity(typed, s.unit, s.supplyUnit) : typed;
    const batchQuantity = inSupplyUnit.times(scopeMultiplier(s.scope, units, pieces));
    const unitCost = assertNonNegative(
      D(s.unitCost),
      `supplies.${i}.unitCost`,
      'Custo unitário do insumo',
    );
    return { label: s.label, batchQuantity, unitCost, cost: batchQuantity.times(unitCost) };
  });

  const packagingLines = (input.packagings ?? []).map((p, i) => {
    const qty = assertNonNegative(
      D(p.quantity),
      `packagings.${i}.quantity`,
      'Quantidade de embalagens',
    );
    const batchQuantity = qty.times(scopeMultiplier(p.scope, units, pieces));
    const unitCost = assertNonNegative(
      D(p.unitCost),
      `packagings.${i}.unitCost`,
      'Custo da embalagem',
    );
    return { label: p.label, batchQuantity, unitCost, cost: batchQuantity.times(unitCost) };
  });

  const additionalLines = (input.additionalCosts ?? []).map((c, i) => {
    const qty = assertNonNegative(D(c.quantity), `additionalCosts.${i}.quantity`, 'Quantidade');
    const batchQuantity = qty.times(scopeMultiplier(c.scope, units, pieces));
    const unitCost = assertNonNegative(D(c.unitAmount), `additionalCosts.${i}.unitAmount`, 'Valor');
    return { label: c.description, batchQuantity, unitCost, cost: batchQuantity.times(unitCost) };
  });

  const filament = sum(printLines.map((l) => l.filament));
  const energy = sum(printLines.map((l) => l.energy));
  const depreciation = sum(printLines.map((l) => l.depreciation));
  const maintenance = sum(printLines.map((l) => l.maintenance));
  const labor = sum(laborLines.map((l) => l.cost));
  const supplies = sum(supplyLines.map((l) => l.cost));
  const packaging = sum(packagingLines.map((l) => l.cost));
  const additional = sum(additionalLines.map((l) => l.cost));

  const printSubtotal = filament.plus(energy).plus(depreciation).plus(maintenance);
  const expectedPrintCost = printSubtotal.div(ONE.minus(failureRate));
  const failure = expectedPrintCost.minus(printSubtotal);
  const subtotal = printSubtotal.plus(labor).plus(supplies).plus(packaging).plus(additional);
  const total = subtotal.plus(failure);

  const qtyLine = (l: {
    label?: string;
    batchQuantity: Decimal;
    unitCost: Decimal;
    cost: Decimal;
  }) => ({
    label: l.label,
    batchQuantity: str(l.batchQuantity),
    unitCost: str(l.unitCost),
    totalCost: str(l.cost),
  });

  return {
    commercialUnits: str(units),
    physicalPieces: str(pieces),
    failureRatePct: str(failurePct),
    totals: {
      filamentGrams: str(sum(printLines.map((l) => l.totalGrams))),
      printHours: str(sum(printLines.map((l) => l.totalHours))),
      laborHours: str(sum(laborLines.map((l) => l.batchMinutes)).div(60)),
    },
    costs: {
      filament: str(filament),
      energy: str(energy),
      depreciation: str(depreciation),
      maintenance: str(maintenance),
      labor: str(labor),
      supplies: str(supplies),
      packaging: str(packaging),
      additional: str(additional),
      printSubtotal: str(printSubtotal),
      expectedPrintCost: str(expectedPrintCost),
      failure: str(failure),
      subtotal: str(subtotal),
      total: str(total),
      perPiece: str(total.div(pieces)),
      perUnit: str(total.div(units)),
    },
    lines: {
      prints: printLines.map((l) => ({
        label: l.label,
        totalGrams: str(l.totalGrams),
        totalHours: str(l.totalHours),
        filamentCost: str(l.filament),
        energyCost: str(l.energy),
        depreciationCost: str(l.depreciation),
        maintenanceCost: str(l.maintenance),
        subtotal: str(l.filament.plus(l.energy).plus(l.depreciation).plus(l.maintenance)),
      })),
      labor: laborLines.map((l) => ({
        kind: l.kind,
        description: l.description,
        batchMinutes: str(l.batchMinutes),
        totalCost: str(l.cost),
      })),
      supplies: supplyLines.map(qtyLine),
      packagings: packagingLines.map(qtyLine),
      additionalCosts: additionalLines.map(qtyLine),
    },
  };
}
