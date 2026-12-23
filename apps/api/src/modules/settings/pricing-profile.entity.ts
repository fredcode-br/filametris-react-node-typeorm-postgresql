import { Check, Column, Entity, Index } from 'typeorm';
import { MoneyColumn, PercentColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';

@Entity('pricing_profiles')
@Index('uq_pricing_profiles_name', ['organizationId', 'name'], { unique: true })
@Check('chk_profile_kind', `"kind" IN ('direct', 'marketplace')`)
@Check(
  'chk_profile_scopes',
  `"fixed_fee_scope" IN ('unit','order') AND "shipping_scope" IN ('unit','order') AND "other_fixed_costs_scope" IN ('unit','order')`,
)
@Check(
  'chk_profile_pcts',
  `"fee_pct" >= 0 AND "fee_pct" < 100 AND ("tax_pct" IS NULL OR ("tax_pct" >= 0 AND "tax_pct" < 100)) AND ("margin_pct" IS NULL OR ("margin_pct" >= 0 AND "margin_pct" < 100))`,
)
@Check(
  'chk_profile_amounts',
  `"fixed_fee" >= 0 AND "seller_shipping_cost" >= 0 AND "other_fixed_costs" >= 0`,
)
export class PricingProfile extends TenantEntity {
  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  kind: 'direct' | 'marketplace';

  @PercentColumn({ default: 0 })
  feePct: string;

  @MoneyColumn({ default: 0 })
  fixedFee: string;

  @Column({ type: 'varchar', length: 10, default: 'unit' })
  fixedFeeScope: 'unit' | 'order';

  /** Null → inherits from settings. */
  @PercentColumn({ nullable: true })
  taxPct: string | null;

  /** Null → inherits from settings. */
  @PercentColumn({ nullable: true })
  marginPct: string | null;

  @MoneyColumn({ default: 0 })
  sellerShippingCost: string;

  @Column({ type: 'varchar', length: 10, default: 'unit' })
  shippingScope: 'unit' | 'order';

  @MoneyColumn({ default: 0 })
  otherFixedCosts: string;

  @Column({ type: 'varchar', length: 10, default: 'unit' })
  otherFixedCostsScope: 'unit' | 'order';

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
