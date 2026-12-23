import { describe, expect, it } from 'vitest';
import {
  CalcError,
  filamentPricePerGram,
  filamentPricePerKg,
  filamentReferencePrice,
  filamentSpoolLengthM,
  filamentWeightedAveragePricePerKg,
  fixed,
} from '../src/index.js';

describe('filament prices', () => {
  it('computes price per kg and per gram', () => {
    expect(filamentPricePerKg('89.90', '1').toFixed()).toBe('89.9');
    expect(filamentPricePerKg('120', '0.75').toFixed()).toBe('160');
    expect(filamentPricePerGram('89.9').toFixed()).toBe('0.0899');
  });

  it('keeps full precision without premature rounding', () => {
    const perKg = filamentPricePerKg('100', '3');
    expect(perKg.toFixed(10)).toBe('33.3333333333');
    // 100/3/1000 × 3000 g = 100 exactly when not rounded in between.
    expect(filamentPricePerGram(perKg).times(3000).toDecimalPlaces(20).toFixed()).toBe('100');
  });

  it('rejects zero or negative weight and negative price', () => {
    expect(() => filamentPricePerKg('80', '0')).toThrow(CalcError);
    expect(() => filamentPricePerKg('80', '-1')).toThrow(/negativo/);
    expect(() => filamentPricePerKg('-1', '1')).toThrow(/negativo/);
  });
});

describe('spool length', () => {
  it('matches the reference value for 1 kg PLA 1.75 mm (≈ 335 m)', () => {
    // 1000 / (1.24 × π × 0.875²) = 335.28 m
    expect(fixed(filamentSpoolLengthM('1', '1.24', '1.75'), 2)).toBe('335.28');
  });

  it('PETG 1 kg 1.75 mm ≈ 327 m and 2.85 mm is much shorter', () => {
    expect(fixed(filamentSpoolLengthM('1', '1.27', '1.75'), 2)).toBe('327.36');
    expect(fixed(filamentSpoolLengthM('1', '1.24', '2.85'), 2)).toBe('126.42');
  });

  it('rejects zero density or diameter', () => {
    expect(() => filamentSpoolLengthM('1', '0', '1.75')).toThrow(CalcError);
    expect(() => filamentSpoolLengthM('1', '1.24', '0')).toThrow(CalcError);
  });
});

describe('weighted average price', () => {
  it('weights by purchased mass and includes shipping', () => {
    const avg = filamentWeightedAveragePricePerKg([
      { totalNetWeightKg: '2', totalAmount: '160', shippingAmount: '20' }, // 90/kg
      { totalNetWeightKg: '1', totalAmount: '100' }, // 100/kg
    ]);
    // (180 + 100) / 3 = 93.333...
    expect(avg?.toFixed(4)).toBe('93.3333');
  });

  it('ignores cancelled purchases and returns null without data', () => {
    expect(
      filamentWeightedAveragePricePerKg([
        { totalNetWeightKg: '1', totalAmount: '50', cancelled: true },
      ]),
    ).toBeNull();
    expect(filamentWeightedAveragePricePerKg([])).toBeNull();
  });

  it('uses manual > average > spool precedence', () => {
    const purchases = [{ totalNetWeightKg: '1', totalAmount: '95' }];
    expect(filamentReferencePrice({ spoolPrice: '90', netWeightKg: '1' }).source).toBe('spool');
    const avg = filamentReferencePrice({ spoolPrice: '90', netWeightKg: '1', purchases });
    expect(avg.source).toBe('average');
    expect(avg.pricePerKg.toFixed()).toBe('95');
    const manual = filamentReferencePrice({
      spoolPrice: '90',
      netWeightKg: '1',
      purchases,
      manualPricePerKg: '80',
    });
    expect(manual.source).toBe('manual');
    expect(manual.pricePerGram.toFixed()).toBe('0.08');
  });
});
