import type { EntityManager, EntityTarget, ObjectLiteral } from 'typeorm';
import { TenantRepository } from './tenant-repository.js';

export interface AuthInfo {
  userId: string;
  organizationId: string;
  role: string;
  /** Organization time zone (used to decide "today"). */
  timezone: string;
}

/** Everything a service needs for one request: who is calling and which DB manager to use. */
export class RequestContext {
  constructor(
    readonly auth: AuthInfo,
    readonly manager: EntityManager,
    readonly ip: string | null = null,
  ) {}

  get organizationId(): string {
    return this.auth.organizationId;
  }

  get userId(): string {
    return this.auth.userId;
  }

  /** Repository that always filters and stamps organization_id. */
  repo<T extends ObjectLiteral & { organizationId: string }>(
    entity: EntityTarget<T>,
  ): TenantRepository<T> {
    return new TenantRepository<T>(this.manager.getRepository(entity), this.organizationId);
  }

  /** Runs `fn` in a transaction (reuses the current one when already inside a transaction). */
  async transaction<R>(fn: (ctx: RequestContext) => Promise<R>): Promise<R> {
    if (this.manager.queryRunner?.isTransactionActive) {
      return fn(this);
    }
    return this.manager.transaction((m) => fn(new RequestContext(this.auth, m, this.ip)));
  }
}
