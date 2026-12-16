import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';
import { StoredFile } from '../files/stored-file.entity.js';
import { Product } from './product.entity.js';

@Entity('product_images')
@Index(['productId', 'fileId'], { unique: true })
export class ProductImage extends TenantEntity {
  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product, (p) => p.images, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Relation<Product>;

  @Column({ type: 'uuid' })
  fileId: string;

  @ManyToOne(() => StoredFile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'file_id' })
  file: Relation<StoredFile>;

  @Column({ type: 'int', default: 0 })
  position: number;
}
