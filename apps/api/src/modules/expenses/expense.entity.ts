import {
  Check,
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { MoneyColumn } from '../../database/base.entity.js';
import { TenantEntity } from '../../database/tenant.entity.js';
import { StoredFile } from '../files/stored-file.entity.js';
import { ExpenseCategory } from './expense-category.entity.js';
import { ExpenseRecurrence } from './expense-recurrence.entity.js';

/** "overdue" is never stored: it is derived from status = pending and due_date < today. */
@Entity('expenses')
@Index(['organizationId', 'expenseDate'])
@Index(['organizationId', 'dueDate'])
@Index(['organizationId', 'status'])
@Index('uq_expenses_recurrence_date', ['recurrenceId', 'expenseDate'], {
  unique: true,
  where: '"recurrence_id" IS NOT NULL AND "deleted_at" IS NULL',
})
@Check('chk_expense_status', `"status" IN ('pending','paid','cancelled')`)
@Check('chk_expense_amount', `"amount" > 0`)
@Check('chk_expense_paid', `"status" <> 'paid' OR "paid_at" IS NOT NULL`)
export class Expense extends TenantEntity {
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

  @Column({ type: 'date' })
  expenseDate: string;

  @Column({ type: 'date', nullable: true })
  dueDate: string | null;

  @Column({ type: 'date', nullable: true })
  paidAt: string | null;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: 'pending' | 'paid' | 'cancelled';

  @Column({ type: 'varchar', length: 20, nullable: true })
  paymentMethod: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'uuid', nullable: true })
  receiptFileId: string | null;

  @ManyToOne(() => StoredFile, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'receipt_file_id' })
  receiptFile: Relation<StoredFile> | null;

  @Column({ type: 'uuid', nullable: true })
  recurrenceId: string | null;

  @ManyToOne(() => ExpenseRecurrence, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'recurrence_id' })
  recurrence: Relation<ExpenseRecurrence> | null;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}
