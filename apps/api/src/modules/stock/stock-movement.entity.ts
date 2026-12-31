import type { StockMovementType } from '@filametris/shared';
import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';
import { PrintJob } from '../print-jobs/print-job.entity.js';
import { Product } from '../products/product.entity.js';

/** Insert-only history of every change to products.stock_quantity. */
@Entity('stock_movements')
@Index(['productId', 'createdAt'])
@Check(
  'chk_stock_movement_type',
  `"type" IN ('initial','in','out','adjustment','print','print_reversal','ml_import','ml_sale','ml_cancel','shopee_import','shopee_sale','shopee_cancel')`,
)
export class StockMovement extends TenantEntity {
  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Relation<Product>;

  @Column({ type: 'varchar', length: 20 })
  type: StockMovementType;

  /** Positive = in, negative = out. Zero only in counts that confirmed the balance. */
  @Column({ type: 'int' })
  quantity: number;

  @Column({ type: 'int' })
  balanceAfter: number;

  @Column({ type: 'varchar', length: 300, nullable: true })
  notes: string | null;

  @Column({ type: 'uuid', nullable: true })
  printJobId: string | null;

  @ManyToOne(() => PrintJob, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'print_job_id' })
  printJob: Relation<PrintJob> | null;

  /** Mercado Livre order id. */
  @Column({ type: 'varchar', length: 30, nullable: true })
  mlOrderId: string | null;

  /** Shopee order number (order_sn). */
  @Column({ type: 'varchar', length: 30, nullable: true })
  shopeeOrderSn: string | null;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;
}
