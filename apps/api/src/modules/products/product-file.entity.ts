import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';
import { StoredFile } from '../files/stored-file.entity.js';
import { Product } from './product.entity.js';

@Entity('product_files')
@Index(['productId'])
@Check('chk_product_file_format', `"format" IN ('stl','3mf','obj','gcode','step','stp')`)
@Check('chk_product_file_kind', `"kind" IN ('base','project')`)
@Check('chk_product_file_source', `"file_id" IS NOT NULL OR "external_url" IS NOT NULL`)
export class ProductFile extends TenantEntity {
  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product, (p) => p.files, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Relation<Product>;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 40, nullable: true })
  version: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 10 })
  format: string;

  /** base = model at the root of the product folder; project = slicer/print file (Projetos). */
  @Column({ type: 'varchar', length: 10, default: 'base' })
  kind: 'base' | 'project';

  @Column({ type: 'uuid', nullable: true })
  fileId: string | null;

  @ManyToOne(() => StoredFile, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'file_id' })
  file: Relation<StoredFile> | null;

  @Column({ type: 'varchar', length: 2000, nullable: true })
  externalUrl: string | null;
}
