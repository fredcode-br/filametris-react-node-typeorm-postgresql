import { Check, Column, Entity, Index } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';

/** Mercado Livre account of an organization (one per organization). */
@Entity('ml_connections')
@Index('uq_ml_connections_org', ['organizationId'], { unique: true })
@Index('uq_ml_connections_user', ['mlUserId'], { unique: true })
@Check('chk_ml_connection_status', `"status" IN ('active','reauth_required','disconnected')`)
export class MlConnection extends TenantEntity {
  /** Seller id at Mercado Livre. */
  @Column({ type: 'varchar', length: 30 })
  mlUserId: string;

  @Column({ type: 'varchar', length: 120 })
  nickname: string;

  /** Encrypted (see ml-crypto.ts). */
  @Column({ type: 'text', nullable: true })
  accessTokenEnc: string | null;

  /** Encrypted. Single use: every refresh replaces it. */
  @Column({ type: 'text', nullable: true })
  refreshTokenEnc: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  tokenExpiresAt: Date | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: 'active' | 'reauth_required' | 'disconnected';

  @Column({ type: 'boolean', default: true })
  syncEnabled: boolean;

  /** Orders updated before this moment were already read. */
  @Column({ type: 'timestamptz' })
  ordersCursor: Date;

  @Column({ type: 'timestamptz', nullable: true })
  lastSyncAt: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  lastError: string | null;
}
