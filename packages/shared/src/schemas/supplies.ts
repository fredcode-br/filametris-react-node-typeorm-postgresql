import { z } from 'zod';
import { listQuerySchema } from '../common.js';
import {
  isoDate,
  money,
  optionalText,
  optionalUnitCost,
  optionalUrl,
  optionalUuid,
  quantity,
  requiredText,
  uuid,
} from '../primitives.js';

export const supplyCategorySchema = z.object({ name: requiredText(80, 'Nome') });
export type SupplyCategoryInput = z.input<typeof supplyCategorySchema>;

export const supplyPurchaseSchema = z.object({
  purchasedOn: isoDate(),
  quantity: quantity({ greaterThan: '0' }),
  unitId: uuid(),
  totalAmount: money(),
  shippingAmount: money().default('0'),
  supplierName: optionalText(120),
  notes: optionalText(),
});
export type SupplyPurchaseInput = z.input<typeof supplyPurchaseSchema>;

export const supplySchema = z.object({
  name: requiredText(120, 'Nome'),
  description: optionalText(),
  categoryId: optionalUuid(),
  unitId: uuid(),
  manualUnitCost: optionalUnitCost(),
  supplierName: optionalText(120),
  purchaseUrl: optionalUrl(),
  notes: optionalText(),
  /** Optional first purchase recorded together with the supply. */
  initialPurchase: supplyPurchaseSchema.omit({ unitId: true }).nullable().optional(),
});
export type SupplyInput = z.input<typeof supplySchema>;

export const supplyListQuerySchema = listQuerySchema.extend({
  categoryId: z.uuid().optional(),
});
export type SupplyListQuery = z.infer<typeof supplyListQuerySchema>;
