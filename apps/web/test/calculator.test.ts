import { type ProjectDraft, evaluateProject } from '@filametris/calc-engine';
import { projectSchema } from '@filametris/shared';
import { describe, expect, it } from 'vitest';
import { toProjectInput } from '../src/pages/calculator/calculator-page';
import type { ReferenceDataResponse } from '../src/lib/types';

const refs: ReferenceDataResponse = {
  settings: {
    energyCostPerKwh: '1',
    laborCostPerHour: '30',
    failureRatePct: '0',
    baseMarginPct: '50',
    salesTaxPct: '0',
    additionalCostPerUnit: '0',
    roundingMode: 'none',
  },
  printers: {},
  filaments: {},
  supplies: {},
  packagings: {},
  units: {},
  profiles: [
    {
      id: '2f1c6a3e-1b7d-4c55-9a0e-1f2b3c4d5e6f',
      name: 'Venda direta',
      kind: 'direct',
      isActive: true,
      feePct: '0',
      fixedFee: '0',
      fixedFeeScope: 'unit',
      taxPct: null,
      marginPct: null,
      sellerShippingCost: '0',
      shippingScope: 'order',
      otherFixedCosts: '0',
      otherFixedCostsScope: 'unit',
    },
  ],
  defaults: { directProfileId: '2f1c6a3e-1b7d-4c55-9a0e-1f2b3c4d5e6f', marketplaceProfileId: null },
  meta: { printers: {}, filaments: {}, supplies: {}, packagings: {} },
};

describe('quick calculator', () => {
  it('builds a valid project from manual values and matches the engine', () => {
    const input = toProjectInput(
      {
        units: '2',
        pieces: '',
        filamentId: '__manual__',
        pricePerKg: '100,00',
        printerId: '__manual__',
        watts: '200',
        depreciationPerHour: '1',
        maintenancePerHour: '0',
        grams: '100',
        hours: '2',
        minutes: '0',
        laborMinutesPerUnit: '10',
        extraPerUnit: '',
        packagingId: '',
        marginPct: '',
        profileId: '2f1c6a3e-1b7d-4c55-9a0e-1f2b3c4d5e6f',
      },
      'Teste',
    );
    const parsed = projectSchema.parse(input);
    const evaluation = evaluateProject(parsed as unknown as ProjectDraft, refs);
    // filament 100 g × 0,10 = 10; energy 0,2 kWh × 2 h × 1 = 0,4; depreciation 2;
    // labor 2 × 10 min × 30/h = 10 → total 22,4 → 11,2 per unit; price at 50% margin = 22,4.
    expect(evaluation.cost.costs.total).toBe('22.4');
    expect(evaluation.cost.costs.perUnit).toBe('11.2');
    const direct = evaluation.pricing[0]!;
    expect(direct.ok && direct.result.unitPrice).toBe('22.4');
  });
});
