import { Column, Entity, Index, OneToMany, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';
import { PackagingItem } from './packaging-item.entity.js';

/** Total cost is derived from its items at the supplies' current reference cost. */
@Entity('packagings')
@Index(['organizationId', 'name'])
export class Packaging extends TenantEntity {
  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
  lengthCm: string | null;

  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
  widthCm: string | null;

  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
  heightCm: string | null;

  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
  weightG: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  @OneToMany(() => PackagingItem, (i) => i.packaging, { cascade: true })
  items: Relation<PackagingItem[]>;
}
