import type { PrintJobStatus } from '@filametris/shared';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';
import { Printer } from '../printers/printer.entity.js';
import { Product } from '../products/product.entity.js';
import { Project } from '../projects/project.entity.js';

/** One real print run of a project (project_prints are the planned steps used for costs). */
@Entity('print_jobs')
@Index(['organizationId', 'startedAt'])
@Index(['projectId'])
@Check('chk_print_job_status', `"status" IN ('printing','done','cancelled','failed')`)
@Check('chk_print_job_pieces', `"status" <> 'done' OR "produced_pieces" >= 1`)
@Check(
  'chk_print_job_stock',
  `"stock_posted_at" IS NULL OR ("status" = 'done' AND "stock_units" >= 1)`,
)
export class PrintJob extends TenantEntity {
  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'project_id' })
  project: Relation<Project>;

  @Column({ type: 'uuid', nullable: true })
  printerId: string | null;

  @ManyToOne(() => Printer, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'printer_id' })
  printer: Relation<Printer> | null;

  @Column({ type: 'varchar', length: 12 })
  status: PrintJobStatus;

  @Column({ type: 'int', nullable: true })
  producedPieces: number | null;

  @Column({ type: 'timestamptz' })
  startedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  finishedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /** Set while the result is in the stock; cleared by a reversal. */
  @Column({ type: 'timestamptz', nullable: true })
  stockPostedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  stockUnits: number | null;

  /** Product that received the units (the project's product may change later). */
  @Column({ type: 'uuid', nullable: true })
  stockProductId: string | null;

  @ManyToOne(() => Product, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'stock_product_id' })
  stockProduct: Relation<Product> | null;
}
