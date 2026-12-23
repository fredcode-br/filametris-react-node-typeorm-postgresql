import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';

/** parentId null = category; set = subcategory. */
@Entity('expense_categories')
@Index('uq_expense_categories_name', ['organizationId', 'parentId', 'name'], {
  unique: true,
  where: '"archived_at" IS NULL',
})
export class ExpenseCategory extends TenantEntity {
  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'uuid', nullable: true })
  parentId: string | null;

  @ManyToOne(() => ExpenseCategory, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'parent_id' })
  parent: Relation<ExpenseCategory> | null;

  @Column({ type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;
}
