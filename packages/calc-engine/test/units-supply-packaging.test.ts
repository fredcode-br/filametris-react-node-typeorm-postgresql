import { describe, expect, it } from 'vitest';
import {
  CalcError,
  SYSTEM_UNITS,
  type UnitRef,
  convertQuantity,
  packagingCost,
  supplyReferenceCost,
  supplyUnitCost,
  supplyWeightedAverageUnitCost,
} from '../src/index.js';

const { un, g, kg, m, cm, ml, l } = SYSTEM_UNITS;

describe('unit conversion', () => {
  it('converts compatible units', () => {
    expect(convertQuantity('1.5', kg, g).toFixed()).toBe('1500');
    expect(convertQuantity('250', g, kg).toFixed()).toBe('0.25');
    expect(convertQuantity('30', cm, m).toFixed()).toBe('0.3');
    expect(convertQuantity('2', l, ml).toFixed()).toBe('2000');
    expect(convertQuantity('3', un, un).toFixed()).toBe('3');
  });

  it('rejects incompatible units', () => {
    expect(() => convertQuantity('1', g, m)).toThrow(CalcError);
    expect(() => convertQuantity('1', un, ml)).toThrow(/compatíveis/);
  });

  it('custom units only convert to themselves', () => {
    const roll: UnitRef = { key: 'custom-roll', dimension: 'custom', factorToBase: '1' };
    const pack: UnitRef = { key: 'custom-pack', dimension: 'custom', factorToBase: '1' };
    expect(convertQuantity('2', roll, roll).toFixed()).toBe('2');
    expect(() => convertQuantity('2', roll, pack)).toThrow(CalcError);
  });

  it('rejects negative quantities', () => {
    expect(() => convertQuantity('-1', g, g)).toThrow(/negativo/);
  });
});

describe('supplies', () => {
  it('computes unit cost', () => {
    expect(supplyUnitCost('25', '100').toFixed()).toBe('0.25');
    expect(() => supplyUnitCost('25', '0')).toThrow(CalcError);
  });

  it('computes weighted average converting purchase units', () => {
    // 50 m for R$ 75 (1.5/m) and 2000 cm (= 20 m) for R$ 20 + R$ 4 shipping (1.2/m)
    const avg = supplyWeightedAverageUnitCost(
      [
        { quantity: '50', unit: m, totalAmount: '75' },
        { quantity: '2000', unit: cm, totalAmount: '20', shippingAmount: '4' },
        { quantity: '10', unit: m, totalAmount: '999', cancelled: true },
      ],
      m,
    );
    // (75 + 24) / 70 = 1.4142857...
    expect(avg?.toFixed(6)).toBe('1.414286');
  });

  it('uses manual cost first, then average, then zero', () => {
    expect(supplyReferenceCost({ unit: un }).source).toBe('none');
    expect(
      supplyReferenceCost({
        unit: un,
        purchases: [{ quantity: '10', unit: un, totalAmount: '5' }],
      }).unitCost.toFixed(),
    ).toBe('0.5');
    expect(supplyReferenceCost({ unit: un, manualUnitCost: '0.7' }).source).toBe('manual');
  });
});

describe('packaging cost', () => {
  it('reproduces the spec example (R$ 1,90)', () => {
    const result = packagingCost([
      { quantity: '1', unit: un, supplyUnit: un, supplyUnitCost: '1.20' }, // caixa
      { quantity: '0.30', unit: m, supplyUnit: m, supplyUnitCost: '1.50' }, // plástico bolha
      { quantity: '1', unit: un, supplyUnit: un, supplyUnitCost: '0.10' }, // etiqueta
      { quantity: '50', unit: cm, supplyUnit: m, supplyUnitCost: '0.30' }, // fita, 0,50 m
    ]);
    expect(result.items.map((i) => i.cost.toFixed(2))).toEqual(['1.20', '0.45', '0.10', '0.15']);
    expect(result.total.toFixed(2)).toBe('1.90');
  });

  it('is zero without items', () => {
    expect(packagingCost([]).total.toFixed()).toBe('0');
  });
});
