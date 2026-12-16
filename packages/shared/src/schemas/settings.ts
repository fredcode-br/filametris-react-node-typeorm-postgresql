import { z } from 'zod';
import { FIXED_COST_SCOPES, PRICING_PROFILE_KINDS, ROUNDING_MODES } from '../enums.js';
import {
  booleanish,
  money,
  optionalPercent,
  optionalText,
  optionalUuid,
  percent,
  requiredText,
  unitCost,
} from '../primitives.js';

export const pricingSettingsSchema = z.object({
  energyCostPerKwh: unitCost(),
  laborCostPerHour: unitCost(),
  failureRatePct: percent({ max: '99' }),
  baseMarginPct: percent({ lessThan: '100' }),
  salesTaxPct: percent({ lessThan: '100' }),
  additionalCostPerUnit: money(),
  roundingMode: z.enum(ROUNDING_MODES),
  defaultDirectProfileId: optionalUuid(),
  defaultMarketplaceProfileId: optionalUuid(),
});
export type PricingSettingsInput = z.input<typeof pricingSettingsSchema>;

export const pricingProfileSchema = z.object({
  name: requiredText(80, 'Nome'),
  kind: z.enum(PRICING_PROFILE_KINDS),
  feePct: percent({ lessThan: '100' }),
  fixedFee: money(),
  fixedFeeScope: z.enum(FIXED_COST_SCOPES),
  taxPct: optionalPercent({ lessThan: '100' }),
  marginPct: optionalPercent({ lessThan: '100' }),
  sellerShippingCost: money(),
  shippingScope: z.enum(FIXED_COST_SCOPES),
  otherFixedCosts: money(),
  otherFixedCostsScope: z.enum(FIXED_COST_SCOPES),
  notes: optionalText(),
  isActive: booleanish().default(true),
});
export type PricingProfileInput = z.input<typeof pricingProfileSchema>;
