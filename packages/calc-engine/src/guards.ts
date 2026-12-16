import { type Decimal, HUNDRED, ZERO } from './decimal.js';
import { CalcError } from './errors.js';

export function assertNonNegative(value: Decimal, field: string, label = field): Decimal {
  if (!value.isFinite()) {
    throw new CalcError('INVALID_INPUT', `${label} precisa ser um número válido.`, field);
  }
  if (value.lt(ZERO)) {
    throw new CalcError('NEGATIVE_VALUE', `${label} não pode ser negativo.`, field);
  }
  return value;
}

export function assertPositive(value: Decimal, field: string, label = field): Decimal {
  assertNonNegative(value, field, label);
  if (value.isZero()) {
    throw new CalcError('DIVISION_BY_ZERO', `${label} precisa ser maior que zero.`, field);
  }
  return value;
}

/** Percent given as typed by the user (0–100 by default; upper bound exclusive when `max` < 100). */
export function assertPercent(
  value: Decimal,
  field: string,
  label = field,
  max = HUNDRED,
): Decimal {
  assertNonNegative(value, field, label);
  if (value.gt(max)) {
    throw new CalcError(
      'INVALID_PERCENTAGE',
      `${label} precisa estar entre 0% e ${max.toFixed()}%.`,
      field,
    );
  }
  return value;
}

export function assertInteger(value: Decimal, field: string, label = field): Decimal {
  if (!value.isInteger()) {
    throw new CalcError('INVALID_INPUT', `${label} precisa ser um número inteiro.`, field);
  }
  return value;
}
