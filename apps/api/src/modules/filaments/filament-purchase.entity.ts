import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { MoneyColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';
import { Filament } from './filament.entity.js';

/** Purchase history; base of the weighted average price and of the future stock control. */
@Entity('filament_purchases')
@Index(['organizationId', 'filamentId', 'purchasedOn'])
@Check(
  'chk_filament_purchase',
  `"spool_count" > 0 AND "total_net_weight_kg" > 0 AND "total_amount" >= 0 AND "shipping_amount" >= 0`,
)
export class FilamentPurchase extends TenantEntity {
  @Column({ type: 'uuid' })
  filamentId: string;

  @ManyToOne(() => Filament, (f) => f.purchases, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'filament_id' })
  filament: Relation<Filament>;

  @Column({ type: 'date' })
  purchasedOn: string;

  @Column({ type: 'int', default: 1 })
  spoolCount: number;

  @Column({ type: 'numeric', precision: 12, scale: 4 })
  totalNetWeightKg: string;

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
