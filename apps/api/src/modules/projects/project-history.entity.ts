import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Organization } from '../organizations/organization.entity.js';
import { MoneyColumn, RateColumn } from '../../database/base.entity.js';
import { Project } from './project.entity.js';

/**
 * Server-side calculation. Inputs and results are stored in full precision (jsonb);
 * summary columns serve the dashboard and the product history.
 */
@Entity('project_calculations')
@Index(['organizationId', 'projectId', 'createdAt'])
export class ProjectCalculation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Relation<Organization>;

  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'project_id' })
  project: Relation<Project>;

  @Column({ type: 'varchar', length: 20 })
  engineVersion: string;

  @Column({ type: 'jsonb' })
  inputs: Record<string, unknown>;

  @Column({ type: 'jsonb' })
  results: Record<string, unknown>;

  @MoneyColumn()
  totalCost: string;

  @RateColumn()
  unitCost: string;

  @RateColumn()
  pieceCost: string;

  @MoneyColumn({ nullable: true })
  primaryPrice: string | null;

  @MoneyColumn({ nullable: true })
  primaryProfit: string | null;

  @Column({ type: 'uuid', nullable: true })
  primaryProfileId: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 4 })
  filamentGrams: string;

  @Column({ type: 'numeric', precision: 14, scale: 2 })
  printMinutes: string;

  @Column({ type: 'uuid', nullable: true })
  calculatedBy: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

/** Immutable snapshot created when a project is finalized or recalculated. */
@Entity('project_versions')
@Index(['projectId', 'versionNumber'], { unique: true })
@Check('chk_version_reason', `"reason" IN ('finalize','recalculate')`)
export class ProjectVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Relation<Organization>;

  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'project_id' })
  project: Relation<Project>;

  @Column({ type: 'int' })
  versionNumber: number;

  @Column({ type: 'jsonb' })
  snapshot: Record<string, unknown>;

  @Column({ type: 'uuid' })
  calculationId: string;

  @ManyToOne(() => ProjectCalculation, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'calculation_id' })
  calculation: Relation<ProjectCalculation>;

  @Column({ type: 'varchar', length: 12 })
  reason: 'finalize' | 'recalculate';

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
