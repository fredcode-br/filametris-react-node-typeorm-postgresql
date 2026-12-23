import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { MoneyColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';
import { ExpenseCategory } from './expense-category.entity.js';

@Entity('expense_recurrences')
@Index(['organizationId', 'isActive'])
@Check('chk_recurrence_frequency', `"frequency" IN ('weekly','monthly','yearly')`)
@Check('chk_recurrence_interval', `"interval" >= 1`)
@Check('chk_recurrence_amount', `"amount" > 0`)
export class ExpenseRecurrence extends TenantEntity {
  @Column({ type: 'varchar', length: 200 })
  description: string;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => ExpenseCategory, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category: Relation<ExpenseCategory>;

  @Column({ type: 'uuid', nullable: true })
  subcategoryId: string | null;

  @ManyToOne(() => ExpenseCategory, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'subcategory_id' })
  subcategory: Relation<ExpenseCategory> | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  supplierName: string | null;

  @MoneyColumn()
  amount: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  paymentMethod: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 10 })
  frequency: 'weekly' | 'monthly' | 'yearly';

  @Column({ type: 'int', default: 1 })
  interval: number;

  @Column({ type: 'date' })
  startDate: string;

  @Column({ type: 'date', nullable: true })
  endDate: string | null;

  /** Last occurrence date already generated. */
  @Column({ type: 'date', nullable: true })
  generatedUntil: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
