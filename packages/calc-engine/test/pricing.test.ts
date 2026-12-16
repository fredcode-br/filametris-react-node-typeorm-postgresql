import { describe, expect, it } from 'vitest';
import {
  CalcError,
  type PricingParams,
  compareProfiles,
  resolvePricingParams,
  roundPrice,
  simulatePrice,
  suggestPrice,
} from '../src/index.js';

const marketplace: PricingParams = {
  feePct: '14',
  fixedFee: '6',
  fixedFeeScope: 'unit',
  taxPct: '6',
  marginPct: '30',
  sellerShippingCost: '0',
  shippingScope: 'unit',
  otherFixedCosts: '0',
  otherFixedCostsScope: 'unit',
  roundingMode: 'none',
};

const direct: PricingParams = { ...marketplace, feePct: '0', fixedFee: '0' };

describe('suggested price', () => {
  it('reproduces the approved example: R$ 52,00 with 30% margin on price', () => {
    const r = suggestPrice({ unitCost: '20', commercialUnits: '1', params: marketplace });
    expect(r.unitPrice).toBe('52');
    expect(r.feeAmount).toBe('13.28'); // 7.28 + 6.00
    expect(r.taxAmount).toBe('3.12');
    expect(r.unitProfit).toBe('15.6');
    expect(r.effectiveMargin).toBe('0.3');
    expect(r.markup).toBe('2.6');
    expect(r.isLoss).toBe(false);
  });

  it('divides per-order fixed fees by units per order', () => {
    const r = suggestPrice({
      unitCost: '20',
      commercialUnits: '3',
      unitsPerOrder: '3',
      params: { ...marketplace, fixedFeeScope: 'order' },
    });
    expect(r.unitPrice).toBe('44');
    expect(r.totalPrice).toBe('132');
    expect(r.effectiveMargin).toBe('0.3');
  });

  it('direct sale uses the same formula with zero fees', () => {
    const r = suggestPrice({ unitCost: '20', commercialUnits: '10', params: direct });
    // 20 / (1 − 0.30 − 0.06) = 31.25
    expect(r.unitPrice).toBe('31.25');
    expect(r.totalProfit).toBe('93.75');
  });

  it('includes seller shipping and other fixed costs', () => {
    const r = suggestPrice({
      unitCost: '20',
      commercialUnits: '1',
      params: {
        ...direct,
        sellerShippingCost: '10',
        otherFixedCosts: '2',
        additionalCostPerUnit: '0.5',
      },
    });
    // (20 + 12.5) / 0.64 = 50.78125
    expect(r.unitPrice).toBe('50.78125');
    expect(Number(r.unitProfit).toFixed(6)).toBe((50.78125 * 0.3).toFixed(6));
  });

  it('blocks denominators equal to or below zero', () => {
    expect(() =>
      suggestPrice({
        unitCost: '10',
        commercialUnits: '1',
        params: { ...marketplace, marginPct: '80' },
      }),
    ).toThrow(CalcError);
    try {
      suggestPrice({
        unitCost: '10',
        commercialUnits: '1',
        params: { ...marketplace, marginPct: '80' },
      });
    } catch (e) {
      expect((e as CalcError).code).toBe('INVALID_DENOMINATOR');
      expect((e as CalcError).message).toMatch(/menor que 100%/);
    }
  });

  it('rejects invalid percentages', () => {
    expect(() =>
      suggestPrice({
        unitCost: '10',
        commercialUnits: '1',
        params: { ...marketplace, taxPct: '-1' },
      }),
    ).toThrow(CalcError);
    expect(() =>
      suggestPrice({
        unitCost: '10',
        commercialUnits: '1',
        params: { ...marketplace, feePct: '101' },
      }),
    ).toThrow(CalcError);
  });

  it('computes the minimum price (zero margin)', () => {
    const r = suggestPrice({ unitCost: '20', commercialUnits: '1', params: marketplace });
    // (20 + 6) / (1 − 0.06 − 0.14) = 32.5
    expect(r.minimumPrice).toBe('32.5');
  });
});

describe('price rounding', () => {
  it('rounds up only the final price', () => {
    expect(roundPrice('31.21', 'none').toFixed()).toBe('31.21');
    expect(roundPrice('31.21', 'up_0_10').toFixed(2)).toBe('31.30');
    expect(roundPrice('31.21', 'up_0_50').toFixed(2)).toBe('31.50');
    expect(roundPrice('31.21', 'up_1_00').toFixed(2)).toBe('32.00');
    expect(roundPrice('31.21', 'ending_90').toFixed(2)).toBe('31.90');
    expect(roundPrice('31.95', 'ending_90').toFixed(2)).toBe('32.90');
    expect(roundPrice('31.90', 'ending_90').toFixed(2)).toBe('31.90');
    expect(roundPrice('32.00', 'up_1_00').toFixed(2)).toBe('32.00');
  });

  it('recomputes profit and margin with the rounded price', () => {
    const r = suggestPrice({
      unitCost: '20',
      commercialUnits: '1',
      params: { ...direct, roundingMode: 'ending_90' },
    });
    expect(r.rawPrice).toBe('31.25');
    expect(r.unitPrice).toBe('31.9');
    expect(Number(r.effectiveMargin)).toBeGreaterThan(0.3);
  });
});

describe('price simulation', () => {
  it('shows a loss when the informed price is below the minimum', () => {
    const r = simulatePrice({
      unitCost: '20',
      commercialUnits: '2',
      params: marketplace,
      unitPrice: '30',
    });
    // 30 − 4.2 − 6 − 1.8 − 20 = −2
    expect(r.unitProfit).toBe('-2');
    expect(r.totalProfit).toBe('-4');
    expect(r.isLoss).toBe(true);
    expect(r.minimumPrice).toBe('32.5');
  });

  it('handles zero price and zero cost', () => {
    const r = simulatePrice({
      unitCost: '0',
      commercialUnits: '1',
      params: direct,
      unitPrice: '0',
    });
    expect(r.effectiveMargin).toBeNull();
    expect(r.markup).toBeNull();
  });
});

describe('precedence and comparison', () => {
  it('applies project > profile > settings', () => {
    const settings = { taxPct: '6', marginPct: '30', roundingMode: 'none' as const };
    const profile = {
      feePct: '14',
      fixedFee: '6',
      fixedFeeScope: 'unit' as const,
      taxPct: null,
      marginPct: '25',
      sellerShippingCost: '0',
      shippingScope: 'unit' as const,
      otherFixedCosts: '0',
      otherFixedCostsScope: 'unit' as const,
    };
    const p1 = resolvePricingParams(settings, profile);
    expect(p1.taxPct).toBe('6');
    expect(p1.marginPct).toBe('25');
    const p2 = resolvePricingParams(settings, profile, { marginPct: '40', taxPct: '' });
    expect(p2.marginPct).toBe('40');
    expect(p2.taxPct).toBe('6');
  });

  it('compares profiles and reports invalid ones without throwing', () => {
    const result = compareProfiles({ unitCost: '20', commercialUnits: '1' }, [
      { id: 'a', name: 'Direta', params: direct },
      { id: 'b', name: 'Inválido', params: { ...marketplace, marginPct: '90' } },
    ]);
    expect(result[0]?.ok).toBe(true);
    expect(result[1]?.ok).toBe(false);
  });
});
