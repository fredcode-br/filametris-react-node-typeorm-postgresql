import { Column, Entity, Index } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';

@Entity('filament_materials')
@Index('uq_filament_materials_name', ['organizationId', 'name'], {
  unique: true,
  where: '"archived_at" IS NULL',
})
export class FilamentMaterial extends TenantEntity {
  @Column({ type: 'varchar', length: 40 })
  name: string;

  /** g/cm³, pre-fills the filament density. */
  @Column({ type: 'numeric', precision: 8, scale: 4, nullable: true })
  defaultDensity: string | null;

  @Column({ type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;
}
