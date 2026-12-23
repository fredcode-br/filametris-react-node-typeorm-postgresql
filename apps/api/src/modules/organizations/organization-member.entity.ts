import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { BaseEntity } from '../../database/base.entity.js';
import { User } from '../auth/user.entity.js';
import { Organization } from './organization.entity.js';

@Entity('organization_members')
@Index(['organizationId', 'userId'], { unique: true })
@Check('chk_member_role', `"role" IN ('owner', 'admin', 'member')`)
export class OrganizationMember extends BaseEntity {
  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Relation<Organization>;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  @Column({ type: 'varchar', length: 20, default: 'owner' })
  role: string;
}
