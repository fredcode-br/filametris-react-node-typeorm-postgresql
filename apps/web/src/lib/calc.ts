import { parseDecimal } from './format';
import type { UnitRef } from '@filametris/calc-engine';
import type { Unit } from './types';

/** Runs an engine computation on user input; returns null while the input is incomplete. */
export function tryCalc<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

/** pt-BR form value → engine decimal string, or throws (caught by tryCalc). */
export function num(v: unknown): string {
  const parsed = parseDecimal(typeof v === 'string' ? v : v == null ? '' : String(v));
  if (parsed === null) throw new Error('incomplete');
  return parsed;
}

/** Like num() but empty → null. */
export function optNum(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  return num(v);
}

/** Same convention as the API: system units use their code, custom units their id. */
export function unitRef(
  u: Pick<Unit, 'id' | 'code' | 'organizationId' | 'dimension' | 'factorToBase'>,
): UnitRef {
  return {
    key: u.organizationId ? u.id : u.code,
    dimension: u.dimension as UnitRef['dimension'],
    factorToBase: u.factorToBase,
  };
}

/** Units a quantity can be typed in, given the unit the item is priced in. */
export function compatibleUnits(units: Unit[], base: Unit | undefined): Unit[] {
  if (!base) return units;
  if (base.dimension === 'custom') return units.filter((u) => u.id === base.id);
  return units.filter((u) => u.dimension === base.dimension);
}
