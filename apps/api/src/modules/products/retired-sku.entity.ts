import { Column, Entity, Index } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';

/**
 * SKUs that no product uses any more (product deleted, or its SKU replaced after a category or
 * color change). They are never handed out again.
 */
@Entity('retired_skus')
@Index('uq_retired_skus_sku', ['organizationId', 'sku'], { unique: true })
export class RetiredSku extends TenantEntity {
  @Column({ type: 'varchar', length: 60 })
  sku: string;

  /** Product that used it (null once the product is deleted). Not a foreign key on purpose. */
  @Column({ type: 'uuid', nullable: true })
  productId: string | null;

  @Column({ type: 'varchar', length: 120 })
  productName: string;

  @Column({ type: 'varchar', length: 20 })
  reason: 'deleted' | 'replaced';
}
