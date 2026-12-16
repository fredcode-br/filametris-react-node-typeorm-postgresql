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
import { MoneyColumn, RateColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';
import { FilamentMaterial } from './filament-material.entity.js';
import { FilamentPurchase } from './filament-purchase.entity.js';

/** Price per kg/g, spool length and average price are derived, never stored. */
@Entity('filaments')
@Index(['organizationId', 'name'])
@Index(['organizationId', 'materialId'])
@Check('chk_filament_positive', `"diameter_mm" > 0 AND "net_weight_kg" > 0 AND "spool_price" >= 0`)
@Check('chk_filament_density', `"density" IS NULL OR "density" > 0`)
@Check(
  'chk_filament_manual',
  `("manual_length_m" IS NULL OR "manual_length_m" > 0) AND ("manual_price_per_kg" IS NULL OR "manual_price_per_kg" >= 0)`,
)
export class Filament extends TenantEntity {
  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  manufacturer: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  brand: string | null;

  @Column({ type: 'uuid' })
  materialId: string;

  @ManyToOne(() => FilamentMaterial, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'material_id' })
  material: Relation<FilamentMaterial>;

  @Column({ type: 'varchar', length: 60, nullable: true })
  colorName: string | null;

  @Column({ type: 'varchar', length: 7, nullable: true })
  colorHex: string | null;

  @Column({ type: 'numeric', precision: 6, scale: 3 })
  diameterMm: string;

  @MoneyColumn()
  spoolPrice: string;

  @Column({ type: 'numeric', precision: 10, scale: 4 })
  netWeightKg: string;

  @Column({ type: 'numeric', precision: 8, scale: 4, nullable: true })
  density: string | null;

  @Column({ type: 'numeric', precision: 5, scale: 1, nullable: true })
  nozzleTempMin: string | null;

  @Column({ type: 'numeric', precision: 5, scale: 1, nullable: true })
  nozzleTempMax: string | null;

  @Column({ type: 'numeric', precision: 5, scale: 1, nullable: true })
  bedTempMin: string | null;

  @Column({ type: 'numeric', precision: 5, scale: 1, nullable: true })
  bedTempMax: string | null;

  /** Length informed by the manufacturer (m). Overrides the computed length. */
  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
  manualLengthM: string | null;

  /** Manual reference price (R$/kg). Overrides the weighted average. */
  @RateColumn({ nullable: true })
  manualPricePerKg: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  supplierName: string | null;

  @Column({ type: 'varchar', length: 2000, nullable: true })
  purchaseUrl: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  @OneToMany(() => FilamentPurchase, (p) => p.filament)
  purchases: Relation<FilamentPurchase[]>;
}
