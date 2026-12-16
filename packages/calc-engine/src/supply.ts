import { D, type Decimal, type DecimalLike, ZERO, sum } from './decimal.js';
import { assertNonNegative, assertPositive } from './guards.js';
import { type UnitRef, convertQuantity } from './units.js';

/** Custo unitário = valor total de aquisição / quantidade adquirida. */
export function supplyUnitCost(totalAmount: DecimalLike, quantity: DecimalLike): Decimal {
  const amount = assertNonNegative(D(totalAmount), 'totalAmount', 'Valor total');
  const qty = assertPositive(D(quantity), 'quantity', 'Quantidade adquirida');
  return amount.div(qty);
}

export interface SupplyPurchaseInput {
  quantity: DecimalLike;
  unit: UnitRef;
  totalAmount: DecimalLike;
  shippingAmount?: DecimalLike | null;
  cancelled?: boolean;
}

/**
 * Custo médio ponderado por unidade do insumo: Σ(valor + frete) / Σ(quantidade convertida
 * para a unidade do insumo). Null when there is no valid purchase.
 */
export function supplyWeightedAverageUnitCost(
  purchases: readonly SupplyPurchaseInput[],
  supplyUnit: UnitRef,
): Decimal | null {
  const valid = purchases.filter((p) => !p.cancelled);
  const totalQty = sum(valid.map((p) => convertQuantity(p.quantity, p.unit, supplyUnit)));
  if (totalQty.lte(ZERO)) {
    return null;
  }
  const totalCost = sum(
    valid.map((p) =>
      assertNonNegative(D(p.totalAmount), 'totalAmount', 'Valor total').plus(
        assertNonNegative(D(p.shippingAmount, 0), 'shippingAmount', 'Frete'),
      ),
    ),
  );
  return totalCost.div(totalQty);
}

export interface SupplyReferenceCost {
  unitCost: Decimal;
  source: 'manual' | 'average' | 'none';
  averageUnitCost: Decimal | null;
}

/** Ordem de uso: valor manual > média ponderada das compras. Sem nenhum dos dois → 0. */
export function supplyReferenceCost(input: {
  manualUnitCost?: DecimalLike | null;
  purchases?: readonly SupplyPurchaseInput[];
  unit: UnitRef;
}): SupplyReferenceCost {
  const averageUnitCost = supplyWeightedAverageUnitCost(input.purchases ?? [], input.unit);
  if (
    input.manualUnitCost !== null &&
    input.manualUnitCost !== undefined &&
    input.manualUnitCost !== ''
  ) {
    return {
      unitCost: assertNonNegative(D(input.manualUnitCost), 'manualUnitCost', 'Custo unitário'),
      source: 'manual',
      averageUnitCost,
    };
  }
  if (averageUnitCost) {
    return { unitCost: averageUnitCost, source: 'average', averageUnitCost };
  }
  return { unitCost: ZERO, source: 'none', averageUnitCost };
}
