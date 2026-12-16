import { D, Decimal, type DecimalLike, ONE, ZERO, pct, str } from './decimal.js';
import { CalcError } from './errors.js';
import { assertInteger, assertNonNegative, assertPercent, assertPositive } from './guards.js';

export const ROUNDING_MODES = ['none', 'up_0_10', 'up_0_50', 'up_1_00', 'ending_90'] as const;
export type RoundingMode = (typeof ROUNDING_MODES)[number];

export const FIXED_COST_SCOPES = ['unit', 'order'] as const;
export type FixedCostScope = (typeof FIXED_COST_SCOPES)[number];

/** Pricing parameters after precedence was applied (project > profile > settings). */
export interface PricingParams {
  /** Taxa percentual do canal (marketplace, maquininha, gateway). */
  feePct: DecimalLike;
  fixedFee: DecimalLike;
  fixedFeeScope: FixedCostScope;
  taxPct: DecimalLike;
  marginPct: DecimalLike;
  sellerShippingCost: DecimalLike;
  shippingScope: FixedCostScope;
  otherFixedCosts: DecimalLike;
  otherFixedCostsScope: FixedCostScope;
  /** Custo adicional por unidade definido nas configurações gerais. */
  additionalCostPerUnit?: DecimalLike;
  roundingMode: RoundingMode;
}

export interface PricingSettingsLevel {
  taxPct: DecimalLike;
  marginPct: DecimalLike;
  additionalCostPerUnit?: DecimalLike | null;
  roundingMode: RoundingMode;
}

export interface PricingProfileLevel {
  feePct: DecimalLike;
  fixedFee: DecimalLike;
  fixedFeeScope: FixedCostScope;
  /** Null/undefined → inherits from settings. */
  taxPct?: DecimalLike | null;
  marginPct?: DecimalLike | null;
  sellerShippingCost: DecimalLike;
  shippingScope: FixedCostScope;
  otherFixedCosts: DecimalLike;
  otherFixedCostsScope: FixedCostScope;
}

export interface PricingOverridesLevel {
  marginPct?: DecimalLike | null;
  taxPct?: DecimalLike | null;
}

const isSet = (v: DecimalLike | null | undefined): v is DecimalLike =>
  v !== null && v !== undefined && v !== '';

/** Precedência: projeto > perfil de venda > configurações gerais. Empty fields inherit. */
export function resolvePricingParams(
  settings: PricingSettingsLevel,
  profile: PricingProfileLevel,
  overrides: PricingOverridesLevel = {},
): PricingParams {
  return {
    feePct: profile.feePct,
    fixedFee: profile.fixedFee,
    fixedFeeScope: profile.fixedFeeScope,
    taxPct: isSet(overrides.taxPct)
      ? overrides.taxPct
      : isSet(profile.taxPct)
        ? profile.taxPct
        : settings.taxPct,
    marginPct: isSet(overrides.marginPct)
      ? overrides.marginPct
      : isSet(profile.marginPct)
        ? profile.marginPct
        : settings.marginPct,
    sellerShippingCost: profile.sellerShippingCost,
    shippingScope: profile.shippingScope,
    otherFixedCosts: profile.otherFixedCosts,
    otherFixedCostsScope: profile.otherFixedCostsScope,
    additionalCostPerUnit: settings.additionalCostPerUnit ?? 0,
    roundingMode: settings.roundingMode,
  };
}

/** Rounds a price up according to the rounding rule. Never rounds down. */
export function roundPrice(price: DecimalLike, mode: RoundingMode): Decimal {
  const p = D(price);
  const ceilTo = (step: string) => {
    const s = new Decimal(step);
    return p.div(s).ceil().times(s);
  };
  switch (mode) {
    case 'none':
      return p;
    case 'up_0_10':
      return ceilTo('0.1');
    case 'up_0_50':
      return ceilTo('0.5');
    case 'up_1_00':
      return ceilTo('1');
    case 'ending_90': {
      const candidate = p.floor().plus('0.9');
      return candidate.gte(p) ? candidate : candidate.plus(1);
    }
    default:
      throw new CalcError('INVALID_INPUT', 'Regra de arredondamento inválida.', 'roundingMode');
  }
}

interface NormalizedParams {
  f: Decimal;
  t: Decimal;
  m: Decimal;
  fixedFeePerUnit: Decimal;
  shippingPerUnit: Decimal;
  otherPerUnit: Decimal;
  fixedPerUnit: Decimal;
}

function normalize(params: PricingParams, unitsPerOrder: Decimal): NormalizedParams {
  const feePct = assertPercent(D(params.feePct, 0), 'feePct', 'Taxa percentual');
  const taxPct = assertPercent(D(params.taxPct, 0), 'taxPct', 'Impostos');
  const marginPct = assertPercent(D(params.marginPct, 0), 'marginPct', 'Margem de lucro');
  const perUnit = (value: DecimalLike, scope: FixedCostScope, field: string, label: string) => {
    const v = assertNonNegative(D(value, 0), field, label);
    return scope === 'order' ? v.div(unitsPerOrder) : v;
  };
  const fixedFeePerUnit = perUnit(params.fixedFee, params.fixedFeeScope, 'fixedFee', 'Taxa fixa');
  const shippingPerUnit = perUnit(
    params.sellerShippingCost,
    params.shippingScope,
    'sellerShippingCost',
    'Frete assumido',
  );
  const otherPerUnit = perUnit(
    params.otherFixedCosts,
    params.otherFixedCostsScope,
    'otherFixedCosts',
    'Outros custos',
  ).plus(
    assertNonNegative(
      D(params.additionalCostPerUnit, 0),
      'additionalCostPerUnit',
      'Custo adicional',
    ),
  );
  return {
    f: pct(feePct),
    t: pct(taxPct),
    m: pct(marginPct),
    fixedFeePerUnit,
    shippingPerUnit,
    otherPerUnit,
    fixedPerUnit: fixedFeePerUnit.plus(shippingPerUnit).plus(otherPerUnit),
  };
}

function denominator(value: Decimal, message: string): Decimal {
  if (value.lte(ZERO)) {
    throw new CalcError('INVALID_DENOMINATOR', message, 'denominator');
  }
  return value;
}

export interface PricingContext {
  /** Custo de produção por unidade comercial. */
  unitCost: DecimalLike;
  /** Unidades comerciais do lote (para totais). */
  commercialUnits: DecimalLike;
  /** Unidades por pedido, usado quando taxas ou frete são por pedido. */
  unitsPerOrder?: DecimalLike;
  params: PricingParams;
}

export interface PriceBreakdown {
  /** Preço unitário analisado. */
  unitPrice: string;
  totalPrice: string;
  feePct: string;
  taxPct: string;
  /** Taxa percentual + taxa fixa, por unidade. */
  feeAmount: string;
  fixedFeePerUnit: string;
  taxAmount: string;
  shippingPerUnit: string;
  otherFixedCostsPerUnit: string;
  /** Preço − taxas − impostos − frete − outros custos fixos. */
  netRevenue: string;
  unitCost: string;
  unitProfit: string;
  totalProfit: string;
  totalRevenue: string;
  totalNetRevenue: string;
  totalFees: string;
  totalTaxes: string;
  totalCost: string;
  /** Lucro / preço (fração, ex.: 0.3 = 30%). Null quando preço = 0. */
  effectiveMargin: string | null;
  /** Preço / custo unitário. Null quando custo = 0. */
  markup: string | null;
  /** Preço que zera o lucro. */
  minimumPrice: string;
  isLoss: boolean;
}

export interface SuggestedPrice extends PriceBreakdown {
  /** Preço antes do arredondamento. */
  rawPrice: string;
  marginPct: string;
  roundingMode: RoundingMode;
}

function prepare(ctx: PricingContext) {
  const unitCost = assertNonNegative(D(ctx.unitCost), 'unitCost', 'Custo unitário');
  const units = assertInteger(
    assertPositive(D(ctx.commercialUnits), 'commercialUnits', 'Unidades comerciais'),
    'commercialUnits',
    'Unidades comerciais',
  );
  const unitsPerOrder = assertPositive(
    D(ctx.unitsPerOrder, 1),
    'unitsPerOrder',
    'Unidades por pedido',
  );
  return { unitCost, units, unitsPerOrder, n: normalize(ctx.params, unitsPerOrder) };
}

function minimumPriceOf(unitCost: Decimal, n: NormalizedParams): Decimal {
  const den = denominator(
    ONE.minus(n.t).minus(n.f),
    'A soma de impostos e taxas precisa ser menor que 100%.',
  );
  return unitCost.plus(n.fixedPerUnit).div(den);
}

function breakdown(
  price: Decimal,
  unitCost: Decimal,
  units: Decimal,
  n: NormalizedParams,
): PriceBreakdown {
  const feeAmount = price.times(n.f).plus(n.fixedFeePerUnit);
  const taxAmount = price.times(n.t);
  const netRevenue = price
    .minus(feeAmount)
    .minus(taxAmount)
    .minus(n.shippingPerUnit)
    .minus(n.otherPerUnit);
  const unitProfit = netRevenue.minus(unitCost);
  return {
    unitPrice: str(price),
    totalPrice: str(price.times(units)),
    feePct: str(n.f.times(100)),
    taxPct: str(n.t.times(100)),
    feeAmount: str(feeAmount),
    fixedFeePerUnit: str(n.fixedFeePerUnit),
    taxAmount: str(taxAmount),
    shippingPerUnit: str(n.shippingPerUnit),
    otherFixedCostsPerUnit: str(n.otherPerUnit),
    netRevenue: str(netRevenue),
    unitCost: str(unitCost),
    unitProfit: str(unitProfit),
    totalProfit: str(unitProfit.times(units)),
    totalRevenue: str(price.times(units)),
    totalNetRevenue: str(netRevenue.times(units)),
    totalFees: str(feeAmount.times(units)),
    totalTaxes: str(taxAmount.times(units)),
    totalCost: str(unitCost.times(units)),
    effectiveMargin: price.isZero() ? null : str(unitProfit.div(price)),
    markup: unitCost.isZero() ? null : str(price.div(unitCost)),
    minimumPrice: str(minimumPriceOf(unitCost, n)),
    isLoss: unitProfit.lt(ZERO),
  };
}

/**
 * Preço sugerido = (custo unitário + custos fixos por unidade) / (1 − margem − impostos − taxa %).
 * Margem sobre o preço de venda. O mesmo cálculo serve venda direta e marketplace.
 */
export function suggestPrice(ctx: PricingContext): SuggestedPrice {
  const { unitCost, units, n } = prepare(ctx);
  const den = denominator(
    ONE.minus(n.m).minus(n.t).minus(n.f),
    'A soma de margem, impostos e taxas precisa ser menor que 100%.',
  );
  const rawPrice = unitCost.plus(n.fixedPerUnit).div(den);
  const price = roundPrice(rawPrice, ctx.params.roundingMode);
  return {
    ...breakdown(price, unitCost, units, n),
    rawPrice: str(rawPrice),
    marginPct: str(n.m.times(100)),
    roundingMode: ctx.params.roundingMode,
  };
}

/** Simulação com preço informado manualmente. */
export function simulatePrice(ctx: PricingContext & { unitPrice: DecimalLike }): PriceBreakdown {
  const { unitCost, units, n } = prepare(ctx);
  const price = assertNonNegative(D(ctx.unitPrice), 'unitPrice', 'Preço de venda');
  return breakdown(price, unitCost, units, n);
}

export type ProfileComparison<T extends { id: string; name: string }> =
  | (T & { ok: true; result: SuggestedPrice })
  | (T & { ok: false; error: { code: string; message: string } });

/** Suggested price for several profiles at once; an invalid profile yields an error entry. */
export function compareProfiles<T extends { id: string; name: string; params: PricingParams }>(
  base: Omit<PricingContext, 'params'>,
  profiles: readonly T[],
): ProfileComparison<Omit<T, 'params'>>[] {
  return profiles.map(({ params, ...rest }) => {
    try {
      return { ...rest, ok: true as const, result: suggestPrice({ ...base, params }) };
    } catch (err) {
      if (err instanceof CalcError) {
        return { ...rest, ok: false as const, error: { code: err.code, message: err.message } };
      }
      throw err;
    }
  });
}
