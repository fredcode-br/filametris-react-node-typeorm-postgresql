import { D, type Decimal, type DecimalLike } from './decimal.js';
import { CalcError } from './errors.js';
import { assertNonNegative, assertPositive } from './guards.js';

export const UNIT_DIMENSIONS = ['count', 'mass', 'length', 'volume', 'custom'] as const;
export type UnitDimension = (typeof UNIT_DIMENSIONS)[number];

/** A unit as the engine needs it: a dimension and a factor to the dimension's base unit. */
export interface UnitRef {
  /** Unique key (system code or custom unit id). Custom units only convert to themselves. */
  key: string;
  dimension: UnitDimension;
  /** Multiplier to the dimension base (count: un, mass: g, length: m, volume: ml). */
  factorToBase: DecimalLike;
}

/** System units shipped with the product. Codes are stable identifiers. */
export const SYSTEM_UNITS = {
  un: { key: 'un', dimension: 'count', factorToBase: '1' },
  g: { key: 'g', dimension: 'mass', factorToBase: '1' },
  kg: { key: 'kg', dimension: 'mass', factorToBase: '1000' },
  m: { key: 'm', dimension: 'length', factorToBase: '1' },
  cm: { key: 'cm', dimension: 'length', factorToBase: '0.01' },
  ml: { key: 'ml', dimension: 'volume', factorToBase: '1' },
  l: { key: 'l', dimension: 'volume', factorToBase: '1000' },
} as const satisfies Record<string, UnitRef>;

export type SystemUnitCode = keyof typeof SYSTEM_UNITS;

export function areUnitsCompatible(a: UnitRef, b: UnitRef): boolean {
  if (a.dimension === 'custom' || b.dimension === 'custom') {
    return a.key === b.key;
  }
  return a.dimension === b.dimension;
}

/** Converts `quantity` expressed in `from` to the unit `to`. */
export function convertQuantity(quantity: DecimalLike, from: UnitRef, to: UnitRef): Decimal {
  const q = assertNonNegative(D(quantity), 'quantity', 'Quantidade');
  if (!areUnitsCompatible(from, to)) {
    throw new CalcError(
      'INCOMPATIBLE_UNITS',
      'As unidades de medida informadas não são compatíveis entre si.',
      'unit',
    );
  }
  if (from.key === to.key) {
    return q;
  }
  const fromFactor = assertPositive(D(from.factorToBase), 'factorToBase', 'Fator da unidade');
  const toFactor = assertPositive(D(to.factorToBase), 'factorToBase', 'Fator da unidade');
  return q.times(fromFactor).div(toFactor);
}
