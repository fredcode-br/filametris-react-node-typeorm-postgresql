import { Column, Entity, Index } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';

@Entity('supply_categories')
@Index('uq_supply_categories_name', ['organizationId', 'name'], {
  unique: true,
  where: '"archived_at" IS NULL',
})
export class SupplyCategory extends TenantEntity {
  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;
}
