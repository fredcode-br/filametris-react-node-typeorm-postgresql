import { Check, Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Units of measure. organizationId null = system unit shared by all organizations. */
@Entity('units')
@Index('uq_units_system_code', ['code'], { unique: true, where: '"organization_id" IS NULL' })
@Index('uq_units_org_code', ['organizationId', 'code'], {
  unique: true,
  where: '"organization_id" IS NOT NULL AND "archived_at" IS NULL',
})
@Check('chk_unit_dimension', `"dimension" IN ('count','mass','length','volume','custom')`)
@Check('chk_unit_factor', `"factor_to_base" > 0`)
export class Unit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string | null;

  @Column({ type: 'varchar', length: 16 })
  code: string;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  @Column({ type: 'varchar', length: 10 })
  dimension: 'count' | 'mass' | 'length' | 'volume' | 'custom';

  @Column({ type: 'numeric', precision: 20, scale: 10, default: 1 })
  factorToBase: string;

  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;
}
