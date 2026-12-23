import { describe, expect, it } from 'vitest';
import {
  decimal,
  money,
  optionalDecimal,
  percent,
  printerSchema,
  projectSchema,
  registerSchema,
} from '../src/index.js';

describe('decimal primitives', () => {
  it('normalizes numbers and pt-BR commas to canonical strings', () => {
    expect(decimal().parse('12,5')).toBe('12.5');
    expect(decimal().parse(3)).toBe('3');
    expect(money().parse('1.234,56')).toBe('1234.56');
  });

  it('rejects invalid, negative and too precise values', () => {
    expect(decimal().safeParse('abc').success).toBe(false);
    expect(decimal().safeParse('-1').success).toBe(false);
    expect(money().safeParse('1.234').success).toBe(false);
    expect(decimal({ greaterThan: '0' }).safeParse('0').success).toBe(false);
  });

  it('validates percentage ranges', () => {
    expect(percent().safeParse('100').success).toBe(true);
    expect(percent().safeParse('100.01').success).toBe(false);
    expect(percent({ lessThan: '100' }).safeParse('100').success).toBe(false);
    expect(percent({ max: '99' }).safeParse('99.5').success).toBe(false);
  });

  it('compares large decimals without floating point', () => {
    expect(decimal({ max: '999999999999.99' }).safeParse('999999999999.99').success).toBe(true);
    expect(decimal({ max: '999999999999.99' }).safeParse('1000000000000').success).toBe(false);
  });

  it('turns empty optional values into null', () => {
    expect(optionalDecimal().parse('')).toBeNull();
    expect(optionalDecimal().parse(undefined)).toBeNull();
  });
});

describe('domain schemas', () => {
  it('requires printer power in kWh/h or watts', () => {
    const base = { name: 'P1', acquisitionValue: '3000', lifespanHours: '5000' };
    expect(printerSchema.safeParse(base).success).toBe(false);
    expect(printerSchema.safeParse({ ...base, powerWatts: '150' }).success).toBe(true);
  });

  it('rejects residual above reference value', () => {
    const r = printerSchema.safeParse({
      name: 'P1',
      acquisitionValue: '3000',
      residualValue: '4000',
      lifespanHours: '5000',
      powerKwhPerHour: '0.1',
    });
    expect(r.success).toBe(false);
  });

  it('requires filament or manual price on print lines', () => {
    const r = projectSchema.safeParse({
      name: 'X',
      commercialUnits: 1,
      physicalPieces: 1,
      projectDate: '2026-12-16',
      prints: [
        {
          gramsPerCycle: '10',
          minutesPerCycle: '10',
          cycles: '1',
          printerId: '00000000-0000-4000-8000-000000000000',
        },
      ],
    });
    expect(r.success).toBe(false);
  });

  it('enforces password strength', () => {
    const base = { name: 'Ana', email: 'ANA@Example.com ', organizationName: 'Ana 3D' };
    expect(registerSchema.safeParse({ ...base, password: 'short1' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: 'onlyletters' }).success).toBe(false);
    const ok = registerSchema.parse({ ...base, password: 'Segura123' });
    expect(ok.email).toBe('ana@example.com');
  });
});
