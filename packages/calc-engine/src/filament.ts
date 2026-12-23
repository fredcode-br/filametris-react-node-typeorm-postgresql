import { D, type Decimal, type DecimalLike, PI, ZERO, sum } from './decimal.js';
import { CalcError } from './errors.js';
import { assertNonNegative, assertPositive } from './guards.js';

/** Preço por kg = preço do rolo / peso líquido (kg). */
export function filamentPricePerKg(spoolPrice: DecimalLike, netWeightKg: DecimalLike): Decimal {
  const price = assertNonNegative(D(spoolPrice), 'spoolPrice', 'Preço do rolo');
  const weight = assertPositive(D(netWeightKg), 'netWeightKg', 'Peso líquido do rolo');
  return price.div(weight);
}

/** Preço por grama = preço por kg / 1000. */
export function filamentPricePerGram(pricePerKg: DecimalLike): Decimal {
  return assertNonNegative(D(pricePerKg), 'pricePerKg', 'Preço por kg').div(1000);
}

/**
 * Comprimento (m) = (peso kg × 1000) / (densidade g/cm³ × π × (diâmetro mm / 2)²).
 * (g / (g/cm³)) = cm³; cm³ / mm² = 1000 mm³ / mm² = 1000 mm = 1 m.
 */
export function filamentSpoolLengthM(
  netWeightKg: DecimalLike,
  densityGcm3: DecimalLike,
  diameterMm: DecimalLike,
): Decimal {
  const weight = assertNonNegative(D(netWeightKg), 'netWeightKg', 'Peso líquido do rolo');
  const density = assertPositive(D(densityGcm3), 'density', 'Densidade');
  const diameter = assertPositive(D(diameterMm), 'diameterMm', 'Diâmetro');
  const radius = diameter.div(2);
  return weight.times(1000).div(density.times(PI).times(radius.pow(2)));
}

export interface FilamentPurchaseInput {
  totalNetWeightKg: DecimalLike;
  totalAmount: DecimalLike;
  shippingAmount?: DecimalLike | null;
  cancelled?: boolean;
}

/**
 * Preço médio ponderado (R$/kg) das compras válidas: Σ(valor + frete) / Σ(peso).
 * Returns null when there is no valid purchase with weight.
 */
export function filamentWeightedAveragePricePerKg(
  purchases: readonly FilamentPurchaseInput[],
): Decimal | null {
  const valid = purchases.filter((p) => !p.cancelled);
  const totalWeight = sum(
    valid.map((p) => assertNonNegative(D(p.totalNetWeightKg), 'totalNetWeightKg', 'Peso')),
  );
  if (totalWeight.lte(ZERO)) {
    return null;
  }
  const totalCost = sum(
    valid.map((p) =>
      assertNonNegative(D(p.totalAmount), 'totalAmount', 'Valor total').plus(
        assertNonNegative(D(p.shippingAmount, 0), 'shippingAmount', 'Frete'),
      ),
    ),
  );
  return totalCost.div(totalWeight);
}

export type ReferencePriceSource = 'manual' | 'average' | 'spool';

export interface FilamentReferenceInput {
  spoolPrice: DecimalLike;
  netWeightKg: DecimalLike;
  manualPricePerKg?: DecimalLike | null;
  purchases?: readonly FilamentPurchaseInput[];
}

export interface FilamentReferencePrice {
  pricePerKg: Decimal;
  pricePerGram: Decimal;
  source: ReferencePriceSource;
  spoolPricePerKg: Decimal;
  averagePricePerKg: Decimal | null;
}

/** Ordem de uso: valor manual > média ponderada > preço do rolo / peso. */
export function filamentReferencePrice(input: FilamentReferenceInput): FilamentReferencePrice {
  const spoolPricePerKg = filamentPricePerKg(input.spoolPrice, input.netWeightKg);
  const averagePricePerKg = filamentWeightedAveragePricePerKg(input.purchases ?? []);
  let pricePerKg = spoolPricePerKg;
  let source: ReferencePriceSource = 'spool';
  if (
    input.manualPricePerKg !== null &&
    input.manualPricePerKg !== undefined &&
    input.manualPricePerKg !== ''
  ) {
    pricePerKg = assertNonNegative(D(input.manualPricePerKg), 'manualPricePerKg', 'Preço manual');
    source = 'manual';
  } else if (averagePricePerKg) {
    pricePerKg = averagePricePerKg;
    source = 'average';
  }
  if (!pricePerKg.isFinite()) {
    throw new CalcError('INVALID_INPUT', 'Preço do filamento inválido.', 'pricePerKg');
  }
  return {
    pricePerKg,
    pricePerGram: filamentPricePerGram(pricePerKg),
    source,
    spoolPricePerKg,
    averagePricePerKg,
  };
}
