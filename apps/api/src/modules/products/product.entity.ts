import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';
import { StoredFile } from '../files/stored-file.entity.js';
import { ProductCategory } from './product-category.entity.js';
import { ProductColor } from './product-color.entity.js';
import { ProductComponent } from './product-component.entity.js';
import { ProductFile } from './product-file.entity.js';
import { ProductImage } from './product-image.entity.js';

@Entity('products')
@Index(['organizationId', 'name'])
// Unique among all products, archived included (retired SKUs are kept in retired_skus).
@Index('uq_products_sku_all', ['organizationId', 'sku'], {
  unique: true,
  where: '"sku" IS NOT NULL',
})
@Check('chk_product_pieces', `"pieces_per_unit" >= 1`)
@Check('chk_product_min_stock', `"min_stock" >= 0`)
@Check('chk_product_status', `"status" IN ('active','inactive')`)
@Check('chk_product_commercial_use', `"commercial_use" IN ('yes','no','unknown')`)
export class Product extends TenantEntity {
  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 60, nullable: true })
  sku: string | null;

  /** Number in the category's sequence when the SKU was generated automatically. */
  @Column({ type: 'int', nullable: true })
  skuNumber: number | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'uuid', nullable: true })
  categoryId: string | null;

  @ManyToOne(() => ProductCategory, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'category_id' })
  category: Relation<ProductCategory> | null;

  @Column({ type: 'uuid', nullable: true })
  subcategoryId: string | null;

  @ManyToOne(() => ProductCategory, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'subcategory_id' })
  subcategory: Relation<ProductCategory> | null;

  @Column({ type: 'uuid', nullable: true })
  colorId: string | null;

  @ManyToOne(() => ProductColor, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'color_id' })
  color: Relation<ProductColor> | null;

  @Column({ type: 'uuid', nullable: true })
  mainImageFileId: string | null;

  @ManyToOne(() => StoredFile, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'main_image_file_id' })
  mainImageFile: Relation<StoredFile> | null;

  @Column({ type: 'boolean', default: false })
  isKit: boolean;

  /** Physical pieces in one commercial unit. */
  @Column({ type: 'int', default: 1 })
  piecesPerUnit: number;

  /**
   * Sellable units in stock. Never written by TypeORM updates (update: false): only
   * stock.service changes it, with atomic SQL and a stock_movements row. Negative = oversold.
   */
  @Column({ type: 'int', default: 0, update: false })
  stockQuantity: number;

  /** Low-stock alert below this quantity (0 = no alert). */
  @Column({ type: 'int', default: 0 })
  minStock: number;

  @Column({ type: 'varchar', length: 2000, nullable: true })
  modelUrl: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  modelAuthor: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  licenseType: string | null;

  @Column({ type: 'varchar', length: 10, default: 'unknown' })
  commercialUse: 'yes' | 'no' | 'unknown';

  @Column({ type: 'text', nullable: true })
  licenseNotes: string | null;

  @Column({ type: 'varchar', length: 2000, nullable: true })
  listingUrl: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 10, default: 'active' })
  status: 'active' | 'inactive';

  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  @OneToMany(() => ProductImage, (i) => i.product)
  images: Relation<ProductImage[]>;

  @OneToMany(() => ProductComponent, (c) => c.product)
  components: Relation<ProductComponent[]>;

  @OneToMany(() => ProductFile, (f) => f.product)
  files: Relation<ProductFile[]>;
}
