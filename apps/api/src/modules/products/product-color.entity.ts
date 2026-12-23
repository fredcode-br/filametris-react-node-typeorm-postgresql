import { Check, Column, Entity, Index } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';

/** Colors selectable on products; the 3-letter code is the SKU suffix. */
@Entity('product_colors')
@Index('uq_product_colors_code', ['organizationId', 'code'], { unique: true })
@Index('uq_product_colors_name', ['organizationId', 'name'], {
  unique: true,
  where: '"archived_at" IS NULL',
})
@Check('chk_product_colors_code', `"code" ~ '^[A-Z]{3}$'`)
export class ProductColor extends TenantEntity {
  @Column({ type: 'varchar', length: 40 })
  name: string;

  @Column({ type: 'varchar', length: 3 })
  code: string;

  @Column({ type: 'varchar', length: 7, nullable: true })
  hexColor: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;
}
