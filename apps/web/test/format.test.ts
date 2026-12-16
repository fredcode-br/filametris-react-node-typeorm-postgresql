import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatMinutes,
  formatMoney,
  parseDecimal,
  toInput,
  toMoneyInput,
} from '../src/lib/format';

const nbsp = (s: string) => s.replace(/\s/g, ' ');

describe('format', () => {
  it('formats BRL with half-up rounding on the decimal value', () => {
    expect(nbsp(formatMoney('1234.565'))).toBe('R$ 1.234,57');
    expect(nbsp(formatMoney('0.005'))).toBe('R$ 0,01');
    expect(formatMoney(null)).toBe('—');
  });

  it('formats ISO dates without timezone shifts', () => {
    expect(formatDate('2026-01-01')).toBe('01/01/2026');
  });

  it('formats minutes as hours and minutes', () => {
    expect(formatMinutes('150')).toBe('2 h 30 min');
    expect(formatMinutes(45)).toBe('45 min');
  });

  it('converts API decimals to pt-BR inputs and back', () => {
    expect(toInput('5.0000')).toBe('5');
    expect(toInput('0.950000')).toBe('0,95');
    expect(toMoneyInput('99.9')).toBe('99,90');
    expect(parseDecimal('1.234,56')).toBe('1234.56');
    expect(parseDecimal('12.5')).toBe('12.5');
    expect(parseDecimal('abc')).toBeNull();
  });
});
