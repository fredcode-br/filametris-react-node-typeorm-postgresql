import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { MoneyColumn, PercentColumn, RateColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';
import { PricingProfile } from './pricing-profile.entity.js';

/** One row per organization with the defaults used by calculations. */
@Entity('pricing_settings')
@Index('uq_pricing_settings_org', ['organizationId'], { unique: true })
@Check(
  'chk_settings_pcts',
  `"failure_rate_pct" >= 0 AND "failure_rate_pct" <= 99 AND "base_margin_pct" >= 0 AND "base_margin_pct" < 100 AND "sales_tax_pct" >= 0 AND "sales_tax_pct" < 100`,
)
@Check(
  'chk_settings_amounts',
  `"energy_cost_per_kwh" >= 0 AND "labor_cost_per_hour" >= 0 AND "additional_cost_per_unit" >= 0`,
)
@Check(
  'chk_settings_rounding',
  `"rounding_mode" IN ('none','up_0_10','up_0_50','up_1_00','ending_90')`,
)
export class PricingSettings extends TenantEntity {
  @Column({ type: 'varchar', length: 3, default: 'BRL' })
  currency: string;

  @RateColumn({ default: 0 })
  energyCostPerKwh: string;

  @RateColumn({ default: 0 })
  laborCostPerHour: string;

  @PercentColumn({ default: 0 })
  failureRatePct: string;

  @PercentColumn({ default: 0 })
  baseMarginPct: string;

  @PercentColumn({ default: 0 })
  salesTaxPct: string;

  @MoneyColumn({ default: 0 })
  additionalCostPerUnit: string;

  @Column({ type: 'varchar', length: 20, default: 'none' })
  roundingMode: string;

  @Column({ type: 'uuid', nullable: true })
  defaultDirectProfileId: string | null;

  @ManyToOne(() => PricingProfile, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'default_direct_profile_id' })
  defaultDirectProfile: Relation<PricingProfile> | null;

  @Column({ type: 'uuid', nullable: true })
  defaultMarketplaceProfileId: string | null;

  @ManyToOne(() => PricingProfile, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'default_marketplace_profile_id' })
  defaultMarketplaceProfile: Relation<PricingProfile> | null;
}
