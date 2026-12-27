import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';
import { Product } from '../products/product.entity.js';

/** A listing of the connected account, or one variation of it. */
@Entity('ml_listings')
@Index('uq_ml_listings_item', ['organizationId', 'itemId', 'variationId'], { unique: true })
@Index(['productId'])
export class MlListing extends TenantEntity {
  /** E.g. MLB123456789. */
  @Column({ type: 'varchar', length: 30 })
  itemId: string;

  /** Empty string when the listing has no variations. */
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

  /** active, paused, closed, under_review… */
  @Column({ type: 'varchar', length: 30 })
  status: string;

  /** Stock kept in Mercado Livre's warehouse (Full): it cannot be changed by the API. */
  @Column({ type: 'boolean', default: false })
  isFull: boolean;

  /** Quantity expected at Mercado Livre: last one read or sent, minus the sales already read. */
  @Column({ type: 'int', default: 0 })
  mlQuantity: number;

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
