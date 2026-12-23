import { D, type Decimal, type DecimalLike, sum } from './decimal.js';
import { assertNonNegative } from './guards.js';
import { type UnitRef, convertQuantity } from './units.js';

export interface PackagingItemInput {
  /** Quantity used, in `unit`. */
  quantity: DecimalLike;
  unit: UnitRef;
  /** Reference cost of the supply per one `supplyUnit`. */
  supplyUnitCost: DecimalLike;
  supplyUnit: UnitRef;
}

export interface PackagingCost {
  items: { quantityInSupplyUnit: Decimal; cost: Decimal }[];
  total: Decimal;
}

/** Custo da embalagem = Σ(quantidade convertida × custo unitário do insumo). */
export function packagingCost(items: readonly PackagingItemInput[]): PackagingCost {
  const lines = items.map((item) => {
    const quantityInSupplyUnit = convertQuantity(item.quantity, item.unit, item.supplyUnit);
    const unitCost = assertNonNegative(D(item.supplyUnitCost), 'supplyUnitCost', 'Custo do insumo');
    return { quantityInSupplyUnit, cost: quantityInSupplyUnit.times(unitCost) };
  });
  return { items: lines, total: sum(lines.map((l) => l.cost)) };
}
