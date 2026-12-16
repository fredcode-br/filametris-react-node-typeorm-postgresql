import type { AuditAction } from '@filametris/shared';
import type { RequestContext } from '../../lib/context.js';
import { AuditLog } from './audit-log.entity.js';

/** Records an audit entry in the same transaction as the change. */
export async function audit(
  ctx: RequestContext,
  entityType: string,
  entityId: string,
  action: AuditAction,
  changes?: Record<string, unknown> | null,
): Promise<void> {
  await ctx.manager.getRepository(AuditLog).insert({
    organizationId: ctx.organizationId,
    userId: ctx.userId || null,
    entityType,
    entityId,
    action,
    changes: (changes ?? null) as never,
    ip: ctx.ip,
  });
}

/** Field-level diff of plain values, for audit "changes". */
export function diff(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(after)) {
    const a = before[key];
    const b = after[key];
    const norm = (v: unknown) => (v instanceof Date ? v.toISOString() : v);
    if (JSON.stringify(norm(a)) !== JSON.stringify(norm(b)))
      out[key] = { from: norm(a), to: norm(b) };
  }
  return out;
}
