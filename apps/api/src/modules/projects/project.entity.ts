import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import { PercentColumn, RateColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';
import { Product } from '../products/product.entity.js';
import { PricingProfile } from '../settings/pricing-profile.entity.js';
import {
  ProjectAdditionalCost,
  ProjectLabor,
  ProjectPackaging,
  ProjectPrint,
  ProjectSupply,
} from './project-lines.entity.js';

@Entity('projects')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'projectDate'])
@Index(['organizationId', 'productId'])
@Check('chk_project_status', `"status" IN ('draft','calculated','finalized','cancelled')`)
@Check('chk_project_origin', `"origin" IN ('manual','quick_calculator')`)
@Check(
  'chk_project_quantities',
  `"commercial_units" >= 1 AND "physical_pieces" >= 1 AND "units_per_order" >= 1`,
)
@Check(
  'chk_project_overrides',
  `("failure_rate_pct" IS NULL OR ("failure_rate_pct" >= 0 AND "failure_rate_pct" <= 99)) AND ("margin_pct" IS NULL OR ("margin_pct" >= 0 AND "margin_pct" < 100)) AND ("labor_cost_per_hour" IS NULL OR "labor_cost_per_hour" >= 0) AND ("energy_cost_per_kwh" IS NULL OR "energy_cost_per_kwh" >= 0)`,
)
export class Project extends TenantEntity {
  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'uuid', nullable: true })
  productId: string | null;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Relation<Product> | null;

  @Column({ type: 'int' })
  commercialUnits: number;

  @Column({ type: 'int' })
  physicalPieces: number;

  @Column({ type: 'int', default: 1 })
  unitsPerOrder: number;

  @Column({ type: 'date' })
  projectDate: string;

  @Column({ type: 'varchar', length: 12, default: 'draft' })
  status: 'draft' | 'calculated' | 'finalized' | 'cancelled';

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'uuid', nullable: true })
  primaryProfileId: string | null;

  @ManyToOne(() => PricingProfile, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'primary_profile_id' })
  primaryProfile: Relation<PricingProfile> | null;

  /** Overrides (null → inherit from settings). */
  @PercentColumn({ nullable: true })
  failureRatePct: string | null;

  @RateColumn({ nullable: true })
  laborCostPerHour: string | null;

  @RateColumn({ nullable: true })
  energyCostPerKwh: string | null;

  @PercentColumn({ nullable: true })
  marginPct: string | null;

  @Column({ type: 'uuid', nullable: true })
  currentVersionId: string | null;

  @Column({ type: 'uuid', nullable: true })
  lastCalculationId: string | null;

  @Column({ type: 'varchar', length: 20, default: 'manual' })
  origin: 'manual' | 'quick_calculator';

  @Column({ type: 'timestamptz', nullable: true })
  finalizedAt: Date | null;

  @OneToMany(() => ProjectPrint, (l) => l.project, { cascade: true })
  prints: Relation<ProjectPrint[]>;

  @OneToMany(() => ProjectLabor, (l) => l.project, { cascade: true })
  labor: Relation<ProjectLabor[]>;

  @OneToMany(() => ProjectSupply, (l) => l.project, { cascade: true })
  supplies: Relation<ProjectSupply[]>;

  @OneToMany(() => ProjectPackaging, (l) => l.project, { cascade: true })
  packagings: Relation<ProjectPackaging[]>;

  @OneToMany(() => ProjectAdditionalCost, (l) => l.project, { cascade: true })
  additionalCosts: Relation<ProjectAdditionalCost[]>;
}
