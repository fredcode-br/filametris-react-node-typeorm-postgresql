import { Column, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { Organization } from '../modules/organizations/organization.entity.js';
import { BaseEntity } from './base.entity.js';

/** Every business table belongs to an organization. Scoping is enforced by TenantRepository. */
export abstract class TenantEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'organization_id' })
  organization?: Relation<Organization>;
}
