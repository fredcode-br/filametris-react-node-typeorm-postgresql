import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';
import { Product } from '../products/product.entity.js';

/** A listing of the connected shop, or one variation ("model") of it. */
@Entity('shopee_listings')
@Index('uq_shopee_listings_item', ['organizationId', 'itemId', 'variationId'], { unique: true })
@Index(['productId'])
export class ShopeeListing extends TenantEntity {
  @Column({ type: 'varchar', length: 30 })
  itemId: string;

  /** model_id at Shopee. Empty string when the listing has no variations. */
  @Column({ type: 'varchar', length: 30, default: '' })
  variationId: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  /** "Cor: Azul" */
  @Column({ type: 'varchar', length: 255, nullable: true })
  variationName: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  sku: string | null;

  @Column({ type: 'varchar', length: 2000, nullable: true })
  permalink: string | null;

  /** active, unlisted, banned, under_review or closed. */
  @Column({ type: 'varchar', length: 30 })
  status: string;

  /** Stock kept in Shopee's warehouse (FBS, "Full"): it cannot be changed by the API. */
  @Column({ type: 'boolean', default: false })
  isFull: boolean;

  /** Quantity expected at Shopee: last one read or sent, minus the sales already read. */
  @Column({ type: 'int', default: 0 })
  remoteQuantity: number;

  @Column({ type: 'uuid', nullable: true })
  productId: string | null;

  @ManyToOne(() => Product, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Relation<Product> | null;

  /** Orders created before this moment are already reflected in the starting quantity. */
  @Column({ type: 'timestamptz', nullable: true })
  linkedAt: Date | null;

  @Column({ type: 'boolean', default: false })
  pushPending: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  lastPushedAt: Date | null;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'timestamptz', nullable: true })
  nextAttemptAt: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  lastError: string | null;
}
