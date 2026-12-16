import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { MoneyColumn, QuantityColumn, RateColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';
import { Filament } from '../filaments/filament.entity.js';
import { Packaging } from '../packagings/packaging.entity.js';
import { Printer } from '../printers/printer.entity.js';
import { Supply } from '../supplies/supply.entity.js';
import { Unit } from '../units/unit.entity.js';
import { Project } from './project.entity.js';

/** Print step. Values are always per cycle. */
@Entity('project_prints')
@Index(['projectId'])
@Check('chk_project_print', `"grams_per_cycle" >= 0 AND "minutes_per_cycle" >= 0 AND "cycles" >= 1`)
export class ProjectPrint extends TenantEntity {
  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, (p) => p.prints, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: Relation<Project>;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  printerId: string | null;

  @ManyToOne(() => Printer, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'printer_id' })
  printer: Relation<Printer> | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  filamentId: string | null;

  @ManyToOne(() => Filament, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'filament_id' })
  filament: Relation<Filament> | null;

  @QuantityColumn()
  gramsPerCycle: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  minutesPerCycle: string;

  @Column({ type: 'int', default: 1 })
  cycles: number;

  @RateColumn({ nullable: true })
  pricePerGramOverride: string | null;

  @RateColumn({ nullable: true })
  powerKwhPerHourOverride: string | null;

  @RateColumn({ nullable: true })
  depreciationPerHourOverride: string | null;

  @RateColumn({ nullable: true })
  maintenancePerHourOverride: string | null;

  @Column({ type: 'int', default: 0 })
  position: number;
}

@Entity('project_labor')
@Index(['projectId'])
@Check(
  'chk_project_labor',
  `"minutes" >= 0 AND "scope" IN ('batch','unit','piece') AND "kind" IN ('setup','removal','finishing','assembly','packing','other')`,
)
export class ProjectLabor extends TenantEntity {
  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, (p) => p.labor, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: Relation<Project>;

  @Column({ type: 'varchar', length: 12 })
  kind: 'setup' | 'removal' | 'finishing' | 'assembly' | 'packing' | 'other';

  @Column({ type: 'varchar', length: 200, nullable: true })
  description: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  minutes: string;

  @Column({ type: 'varchar', length: 6 })
  scope: 'batch' | 'unit' | 'piece';

  @Column({ type: 'int', default: 0 })
  position: number;
}

@Entity('project_supplies')
@Index(['projectId'])
@Check('chk_project_supply', `"quantity" > 0 AND "scope" IN ('batch','unit','piece')`)
export class ProjectSupply extends TenantEntity {
  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, (p) => p.supplies, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: Relation<Project>;

  @Index()
  @Column({ type: 'uuid' })
  supplyId: string;

  @ManyToOne(() => Supply, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'supply_id' })
  supply: Relation<Supply>;

  @QuantityColumn()
  quantity: string;

  @Column({ type: 'uuid' })
  unitId: string;

  @ManyToOne(() => Unit, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unit_id' })
  unit: Relation<Unit>;

  @Column({ type: 'varchar', length: 6 })
  scope: 'batch' | 'unit' | 'piece';

  @Column({ type: 'int', default: 0 })
  position: number;
}

@Entity('project_packagings')
@Index(['projectId'])
@Check('chk_project_packaging', `"quantity" > 0 AND "scope" IN ('batch','unit')`)
export class ProjectPackaging extends TenantEntity {
  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, (p) => p.packagings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: Relation<Project>;

  @Index()
  @Column({ type: 'uuid' })
  packagingId: string;

  @ManyToOne(() => Packaging, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'packaging_id' })
  packaging: Relation<Packaging>;

  @QuantityColumn()
  quantity: string;

  @Column({ type: 'varchar', length: 6 })
  scope: 'batch' | 'unit';

  @Column({ type: 'int', default: 0 })
  position: number;
}

@Entity('project_additional_costs')
@Index(['projectId'])
@Check(
  'chk_project_additional',
  `"unit_amount" >= 0 AND "quantity" > 0 AND "scope" IN ('batch','unit','piece')`,
)
export class ProjectAdditionalCost extends TenantEntity {
  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, (p) => p.additionalCosts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: Relation<Project>;

  @Column({ type: 'varchar', length: 200 })
  description: string;

  @MoneyColumn()
  unitAmount: string;

  @QuantityColumn()
  quantity: string;

  @Column({ type: 'varchar', length: 6 })
  scope: 'batch' | 'unit' | 'piece';

  @Column({ type: 'int', default: 0 })
  position: number;
}
