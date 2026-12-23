import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { MoneyColumn, QuantityColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';
import { Unit } from '../units/unit.entity.js';
import { Supply } from './supply.entity.js';

@Entity('supply_purchases')
@Index(['organizationId', 'supplyId', 'purchasedOn'])
@Check('chk_supply_purchase', `"quantity" > 0 AND "total_amount" >= 0 AND "shipping_amount" >= 0`)
export class SupplyPurchase extends TenantEntity {
  @Column({ type: 'uuid' })
  supplyId: string;

  @ManyToOne(() => Supply, (s) => s.purchases, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'supply_id' })
  supply: Relation<Supply>;

  @Column({ type: 'date' })
  purchasedOn: string;

  @QuantityColumn()
  quantity: string;

  /** Must be compatible with the supply unit. */
  @Column({ type: 'uuid' })
  unitId: string;

  @ManyToOne(() => Unit, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unit_id' })
  unit: Relation<Unit>;

  @MoneyColumn()
  totalAmount: string;

  @MoneyColumn({ default: 0 })
  shippingAmount: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  supplierName: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;
}
