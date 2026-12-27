import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';
import { Product } from '../products/product.entity.js';

/** Sales already handled. The unique index makes repeated notifications harmless. */
@Entity('ml_order_items')
@Index('uq_ml_order_items', ['organizationId', 'orderId', 'itemId', 'variationId'], {
  unique: true,
})
@Check('chk_ml_order_item_status', `"status" IN ('applied','reverted','kept','ignored')`)
export class MlOrderItem extends TenantEntity {
  @Column({ type: 'varchar', length: 30 })
  orderId: string;

  @Column({ type: 'varchar', length: 30 })
  itemId: string;

  @Column({ type: 'varchar', length: 30, default: '' })
  variationId: string;

  @Column({ type: 'uuid', nullable: true })
  productId: string | null;

  @ManyToOne(() => Product, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Relation<Product> | null;

  @Column({ type: 'int' })
  quantity: number;

  /**
   * applied = taken from the stock; reverted = cancelled and returned to the stock;
   * kept = cancelled after shipping (the piece left, so the stock is not changed);
   * ignored = shipped by Full or cancelled before being read.
   */
  @Column({ type: 'varchar', length: 10 })
  status: 'applied' | 'reverted' | 'kept' | 'ignored';
}
