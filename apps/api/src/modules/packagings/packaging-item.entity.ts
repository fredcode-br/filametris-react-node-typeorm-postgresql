import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { QuantityColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';
import { Supply } from '../supplies/supply.entity.js';
import { Unit } from '../units/unit.entity.js';
import { Packaging } from './packaging.entity.js';

@Entity('packaging_items')
@Index(['packagingId', 'supplyId'], { unique: true })
@Check('chk_packaging_item_qty', `"quantity" > 0`)
export class PackagingItem extends TenantEntity {
  @Column({ type: 'uuid' })
  packagingId: string;

  @ManyToOne(() => Packaging, (p) => p.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'packaging_id' })
  packaging: Relation<Packaging>;

  @Index()
  @Column({ type: 'uuid' })
  supplyId: string;

  @ManyToOne(() => Supply, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'supply_id' })
  supply: Relation<Supply>;

  @QuantityColumn()
  quantity: string;

  @Column({ type: 'uuid' })
  unitId: string;

  @ManyToOne(() => Unit, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unit_id' })
  unit: Relation<Unit>;

  @Column({ type: 'int', default: 0 })
  position: number;
}
