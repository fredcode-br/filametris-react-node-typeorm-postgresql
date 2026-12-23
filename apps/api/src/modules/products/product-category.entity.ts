import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';

/** parentId null = category; set = subcategory. Only main categories have a SKU code. */
@Entity('product_categories')
@Index('uq_product_categories_code', ['organizationId', 'code'], {
  unique: true,
  where: '"code" IS NOT NULL',
})
@Check('chk_product_categories_code', `"code" IS NULL OR "code" ~ '^[A-Z]{3}$'`)
@Index('uq_product_categories_name', ['organizationId', 'parentId', 'name'], {
  unique: true,
  where: '"archived_at" IS NULL',
})
export class ProductCategory extends TenantEntity {
  @Column({ type: 'varchar', length: 80 })
  name: string;

  /** 3 letters, unique in the organization (archived included, so SKUs never repeat). */
  @Column({ type: 'varchar', length: 3, nullable: true })
  code: string | null;

  /** Last SKU number used in this category. */
  @Column({ type: 'int', default: 0 })
  skuSequence: number;

  @Column({ type: 'uuid', nullable: true })
  parentId: string | null;

  @ManyToOne(() => ProductCategory, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'parent_id' })
  parent: Relation<ProductCategory> | null;

  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;
}
