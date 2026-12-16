import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { QuantityColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';
import { Product } from './product.entity.js';

/** Kit composition (informational; the kit cost comes from its project). */
@Entity('product_components')
@Index(['productId'])
@Check('chk_component_qty', `"quantity" > 0`)
export class ProductComponent extends TenantEntity {
  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product, (p) => p.components, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Relation<Product>;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @QuantityColumn()
  quantity: string;

  @Column({ type: 'uuid', nullable: true })
  componentProductId: string | null;

  @ManyToOne(() => Product, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'component_product_id' })
  componentProduct: Relation<Product> | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'int', default: 0 })
  position: number;
}
