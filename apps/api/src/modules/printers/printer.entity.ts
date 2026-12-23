import { Check, Column, Entity, Index } from 'typeorm';
import { MoneyColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';

/** Hourly costs (depreciation, maintenance, energy) are derived by the calculation engine. */
@Entity('printers')
@Index(['organizationId', 'name'])
@Index(['organizationId', 'status'])
@Check('chk_printer_status', `"status" IN ('active','maintenance','inactive','archived')`)
@Check(
  'chk_printer_values',
  `"acquisition_value" >= 0 AND ("reference_value" IS NULL OR "reference_value" >= 0) AND "residual_value" >= 0 AND "lifetime_maintenance_cost" >= 0 AND "power_kwh_per_hour" >= 0`,
)
@Check('chk_printer_lifespan', `"lifespan_hours" > 0`)
@Check(
  'chk_printer_residual',
  `"residual_value" <= COALESCE("reference_value", "acquisition_value")`,
)
export class Printer extends TenantEntity {
  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  manufacturer: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  model: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  serialNumber: string | null;

  @Column({ type: 'varchar', length: 10, default: 'fdm' })
  technology: string;

  @MoneyColumn()
  acquisitionValue: string;

  /** Empty → acquisition value. */
  @MoneyColumn({ nullable: true })
  referenceValue: string | null;

  @MoneyColumn({ default: 0 })
  residualValue: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  lifespanHours: string;

  @MoneyColumn({ default: 0 })
  lifetimeMaintenanceCost: string;

  @Column({ type: 'numeric', precision: 12, scale: 6 })
  powerKwhPerHour: string;

  @Column({ type: 'date', nullable: true })
  acquiredOn: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 12, default: 'active' })
  status: 'active' | 'maintenance' | 'inactive' | 'archived';
}
