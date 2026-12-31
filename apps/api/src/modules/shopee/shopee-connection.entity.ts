import { Check, Column, Entity, Index } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';

/** Shopee shop of an organization (one per organization). */
@Entity('shopee_connections')
@Index('uq_shopee_connections_org', ['organizationId'], { unique: true })
@Index('uq_shopee_connections_shop', ['shopId'], { unique: true })
@Check('chk_shopee_connection_status', `"status" IN ('active','reauth_required','disconnected')`)
export class ShopeeConnection extends TenantEntity {
  @Column({ type: 'varchar', length: 30 })
  shopId: string;

  /** Application that got the tokens. They are useless to another one. */
  @Column({ type: 'varchar', length: 30 })
  partnerId: string;

  @Column({ type: 'varchar', length: 120 })
  shopName: string;

  /** Encrypted (see shopee-crypto.ts). Valid for 4 hours. */
  @Column({ type: 'text', nullable: true })
  accessTokenEnc: string | null;

  /** Encrypted. Valid for 30 days; every refresh replaces it. */
  @Column({ type: 'text', nullable: true })
  refreshTokenEnc: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  tokenExpiresAt: Date | null;

  /** End of the seller's authorization (at most 365 days). A new one is needed afterwards. */
  @Column({ type: 'timestamptz', nullable: true })
  authorizationExpiresAt: Date | null;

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
