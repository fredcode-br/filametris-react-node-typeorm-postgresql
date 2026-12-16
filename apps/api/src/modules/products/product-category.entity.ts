import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';

/** parentId null = category; set = subcategory. */
@Entity('product_categories')
@Index('uq_product_categories_name', ['organizationId', 'parentId', 'name'], {
  unique: true,
  where: '"archived_at" IS NULL',
})
export class ProductCategory extends TenantEntity {
  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'uuid', nullable: true })
  parentId: string | null;

  @ManyToOne(() => ProductCategory, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'parent_id' })
  parent: Relation<ProductCategory> | null;

  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;
}
