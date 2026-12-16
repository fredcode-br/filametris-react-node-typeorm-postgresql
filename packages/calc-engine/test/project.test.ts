import { describe, expect, it } from 'vitest';
import {
  CalcError,
  SYSTEM_UNITS,
  calculateProjectCost,
  type ProjectCostInput,
} from '../src/index.js';

const printLine = {
  gramsPerCycle: '150',
  minutesPerCycle: '240',
  cycles: '3',
  pricePerGram: '0.09', // R$ 90/kg
  powerKwhPerHour: '0.15',
  depreciationPerHour: '0.5',
  maintenancePerHour: '0.2',
};

const base: ProjectCostInput = {
  commercialUnits: '3',
  physicalPieces: '3',
  energyCostPerKwh: '1',
  laborCostPerHour: '30',
  failureRatePct: '0',
  prints: [printLine],
};

describe('project cost — print lines', () => {
  it('multiplies per-cycle values by the number of cycles (spec example)', () => {
    const r = calculateProjectCost(base);
    expect(r.totals.filamentGrams).toBe('450');
    expect(r.totals.printHours).toBe('12');
    expect(r.costs.filament).toBe('40.5'); // 450 × 0.09
    expect(r.costs.energy).toBe('1.8'); // 12 h × 0.15 × 1
    expect(r.costs.depreciation).toBe('6');
    expect(r.costs.maintenance).toBe('2.4');
    expect(r.costs.printSubtotal).toBe('50.7');
    expect(r.costs.total).toBe('50.7');
    expect(r.costs.perUnit).toBe('16.9');
  });

  it('sums several print steps with different printers and filaments', () => {
    const r = calculateProjectCost({
      ...base,
      prints: [
        printLine,
        {
          ...printLine,
          gramsPerCycle: '20',
          minutesPerCycle: '30',
          cycles: '1',
          pricePerGram: '0.2',
        },
      ],
    });
    expect(r.totals.filamentGrams).toBe('470');
    expect(r.totals.printHours).toBe('12.5');
    expect(r.lines.prints).toHaveLength(2);
    expect(r.lines.prints[1]?.filamentCost).toBe('4');
  });
});

describe('project cost — failure rate', () => {
  it('applies the failure rate only to the print subtotal', () => {
    const r = calculateProjectCost({
      ...base,
      failureRatePct: '5',
      prints: [
        {
          ...printLine,
          gramsPerCycle: '100',
          minutesPerCycle: '0',
          cycles: '1',
          pricePerGram: '0.1',
        },
      ],
      packagings: [{ quantity: '1', unitCost: '100', scope: 'batch' }],
    });
    // Print subtotal R$ 10,00 at 5% → expected 10.526315..., failure 0.526315...
    expect(Number(r.costs.expectedPrintCost).toFixed(2)).toBe('10.53');
    expect(Number(r.costs.failure).toFixed(2)).toBe('0.53');
    // Packaging (100) is not affected by the failure rate.
    expect(Number(r.costs.total).toFixed(4)).toBe('110.5263');
  });

  it('accepts 0% and rejects 100% or more (division by zero)', () => {
    expect(calculateProjectCost({ ...base, failureRatePct: '0' }).costs.failure).toBe('0');
    expect(() => calculateProjectCost({ ...base, failureRatePct: '100' })).toThrow(CalcError);
    expect(() => calculateProjectCost({ ...base, failureRatePct: '-1' })).toThrow(CalcError);
    expect(calculateProjectCost({ ...base, failureRatePct: '99' }).costs.expectedPrintCost).toBe(
      '5070',
    );
  });
});

describe('project cost — labor, supplies, packaging, other costs and kits', () => {
  it('handles a kit: 10 kits × 4 pieces with per-piece and per-unit scopes', () => {
    const r = calculateProjectCost({
      commercialUnits: '10',
      physicalPieces: '40',
      energyCostPerKwh: '0.9',
      laborCostPerHour: '20',
      failureRatePct: '0',
      prints: [],
      labor: [
        { kind: 'setup', minutes: '30', scope: 'batch' }, // 30 min
        { kind: 'finishing', minutes: '3', scope: 'piece' }, // 120 min
        { kind: 'packing', minutes: '2', scope: 'unit' }, // 20 min
      ],
      supplies: [
        {
          label: 'Ímã',
          quantity: '1',
          supplyUnit: SYSTEM_UNITS.un,
          unitCost: '0.5',
          scope: 'piece',
        },
        {
          label: 'Fita',
          quantity: '20',
          unit: SYSTEM_UNITS.cm,
          supplyUnit: SYSTEM_UNITS.m,
          unitCost: '0.3',
          scope: 'unit',
        },
      ],
      packagings: [{ label: 'Caixa', quantity: '1', unitCost: '1.9', scope: 'unit' }],
      additionalCosts: [{ description: 'Arte', unitAmount: '15', quantity: '1', scope: 'batch' }],
    });
    expect(r.lines.labor.map((l) => l.batchMinutes)).toEqual(['30', '120', '20']);
    expect(r.totals.laborHours.startsWith('2.8333333')).toBe(true);
    expect(Number(r.costs.labor).toFixed(2)).toBe('56.67'); // 170 min × 20/60
    expect(r.lines.supplies[0]?.batchQuantity).toBe('40'); // 40 ímãs
    expect(r.lines.supplies[1]?.batchQuantity).toBe('2'); // 10 × 0.2 m
    expect(r.costs.supplies).toBe('20.6');
    expect(r.costs.packaging).toBe('19');
    expect(r.costs.additional).toBe('15');
    const total = Number(r.costs.total);
    expect(total.toFixed(2)).toBe('111.27');
    expect(Number(r.costs.perUnit).toFixed(4)).toBe((total / 10).toFixed(4));
    expect(Number(r.costs.perPiece).toFixed(4)).toBe((total / 40).toFixed(4));
  });

  it('labor is independent of print time', () => {
    const r = calculateProjectCost({
      ...base,
      labor: [{ kind: 'other', minutes: '60', scope: 'batch' }],
    });
    expect(r.costs.labor).toBe('30');
    expect(r.totals.printHours).toBe('12');
  });
});

describe('project cost — validation', () => {
  it('rejects zero/negative/fractional units and pieces', () => {
    expect(() => calculateProjectCost({ ...base, commercialUnits: '0' })).toThrow(CalcError);
    expect(() => calculateProjectCost({ ...base, physicalPieces: '-2' })).toThrow(CalcError);
    expect(() => calculateProjectCost({ ...base, commercialUnits: '1.5' })).toThrow(/inteiro/);
  });

  it('rejects negative costs and quantities and zero cycles', () => {
    expect(() =>
      calculateProjectCost({ ...base, prints: [{ ...printLine, gramsPerCycle: '-1' }] }),
    ).toThrow(CalcError);
    expect(() =>
      calculateProjectCost({ ...base, prints: [{ ...printLine, cycles: '0' }] }),
    ).toThrow(CalcError);
    expect(() =>
      calculateProjectCost({
        ...base,
        packagings: [{ quantity: '1', unitCost: '-3', scope: 'unit' }],
      }),
    ).toThrow(CalcError);
  });

  it('rejects incompatible supply units', () => {
    expect(() =>
      calculateProjectCost({
        ...base,
        supplies: [
          {
            quantity: '1',
            unit: SYSTEM_UNITS.g,
            supplyUnit: SYSTEM_UNITS.un,
            unitCost: '1',
            scope: 'batch',
          },
        ],
      }),
    ).toThrow(/compatíveis/);
  });

  it('handles extreme values without losing precision', () => {
    const r = calculateProjectCost({
      ...base,
      commercialUnits: '100000',
      physicalPieces: '100000',
      prints: [
        {
          ...printLine,
          gramsPerCycle: '0.001',
          minutesPerCycle: '1',
          cycles: '100000',
          pricePerGram: '0.000123',
        },
      ],
    });
    expect(r.totals.filamentGrams).toBe('100');
    expect(r.costs.filament).toBe('0.0123');
  });
});
