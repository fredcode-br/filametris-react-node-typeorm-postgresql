import { Decimal as DecimalBase } from 'decimal.js';

/**
 * Isolated Decimal constructor for the engine. 40 significant digits and
 * half-up rounding; intermediate values are never rounded (only on output).
 */
export const Decimal = DecimalBase.clone({ precision: 40, rounding: DecimalBase.ROUND_HALF_UP });
export type Decimal = InstanceType<typeof Decimal>;

/** Any value accepted as a decimal input. Strings are preferred (exact). */
export type DecimalLike = string | number | Decimal;

export const ZERO = new Decimal(0);
export const ONE = new Decimal(1);
export const HUNDRED = new Decimal(100);
export const PI = Decimal.acos(-1);

export function D(value: DecimalLike | null | undefined, fallback?: DecimalLike): Decimal {
  if (value === null || value === undefined || value === '') {
    if (fallback === undefined) {
      throw new TypeError('Valor decimal ausente');
    }
    return new Decimal(fallback);
  }
  if (typeof value === 'string') {
    // Accept pt-BR decimal comma in a single, unambiguous form ("12,5").
    const normalized = /^-?\d+,\d+$/.test(value.trim()) ? value.trim().replace(',', '.') : value;
    return new Decimal(normalized);
  }
  return new Decimal(value);
}

/** Converts a percentage (e.g. "14.5") to its decimal fraction (0.145). */
export function pct(value: DecimalLike | null | undefined): Decimal {
  return D(value, 0).div(HUNDRED);
}

/** Full-precision string, without exponent notation. */
export function str(value: Decimal): string {
  return value.toFixed();
}

/** Money for display/persistence summary columns: 2 decimals, half-up. */
export function money(value: Decimal): string {
  return value.toFixed(2, Decimal.ROUND_HALF_UP);
}

/** Fixed number of decimals, half-up. */
export function fixed(value: Decimal, decimals: number): string {
  return value.toFixed(decimals, Decimal.ROUND_HALF_UP);
}

export function sum(values: Decimal[]): Decimal {
  return values.reduce((acc, v) => acc.plus(v), ZERO);
}
