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
import { RateColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';
import { Unit } from '../units/unit.entity.js';
import { SupplyCategory } from './supply-category.entity.js';
import { SupplyPurchase } from './supply-purchase.entity.js';

/** Unit cost = manual value, or weighted average of purchases (derived). */
@Entity('supplies')
@Index(['organizationId', 'name'])
@Check('chk_supply_manual_cost', `"manual_unit_cost" IS NULL OR "manual_unit_cost" >= 0`)
export class Supply extends TenantEntity {
  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'uuid', nullable: true })
  categoryId: string | null;

  @ManyToOne(() => SupplyCategory, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'category_id' })
  category: Relation<SupplyCategory> | null;

  @Column({ type: 'uuid' })
  unitId: string;

  @ManyToOne(() => Unit, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unit_id' })
  unit: Relation<Unit>;

  @RateColumn({ nullable: true })
  manualUnitCost: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  supplierName: string | null;

  @Column({ type: 'varchar', length: 2000, nullable: true })
  purchaseUrl: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  @OneToMany(() => SupplyPurchase, (p) => p.supply)
  purchases: Relation<SupplyPurchase[]>;
}
