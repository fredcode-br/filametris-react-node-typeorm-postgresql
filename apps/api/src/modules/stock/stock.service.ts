import type {
  StockMovementListQuery,
  StockMovementType,
  stockAdjustSchema,
} from '@filametris/shared';
import type { z } from 'zod';
import type { RequestContext } from '../../lib/context.js';
import { notFound, unprocessable } from '../../lib/errors.js';
import { paginate } from '../../lib/pagination.js';
import { Product } from '../products/product.entity.js';
import { notifyStockChanged } from './stock-events.js';
import { StockMovement } from './stock-movement.entity.js';

export interface MovementInfo {
  type: StockMovementType;
  notes?: string | null;
  printJobId?: string | null;
  mlOrderId?: string | null;
  shopeeOrderSn?: string | null;
}

async function recordMovement(
  tx: RequestContext,
  productId: string,
  quantity: number,
  balanceAfter: number,
  info: MovementInfo,
) {
  const repo = tx.repo(StockMovement);
  await repo.save(
    repo.create({
      productId,
      quantity,
      balanceAfter,
      type: info.type,
      notes: info.notes ?? null,
      printJobId: info.printJobId ?? null,
      mlOrderId: info.mlOrderId ?? null,
      shopeeOrderSn: info.shopeeOrderSn ?? null,
      createdBy: tx.userId || null,
    }),
  );
  // Linked listings are updated by the worker of each sales channel.
  for (const table of ['ml_listings', 'shopee_listings'])
    await tx.manager.query(
      `UPDATE "${table}" SET "push_pending" = true, "attempts" = 0, "next_attempt_at" = NULL
       WHERE "product_id" = $1 AND "organization_id" = $2`,
      [productId, tx.organizationId],
    );
}

/**
 * Adds (or removes, when negative) units atomically and records the movement. Must run inside a
 * transaction; call notifyStockChanged after it commits. Returns the new balance.
 */
export async function changeStock(
  tx: RequestContext,
  productId: string,
  delta: number,
  info: MovementInfo,
): Promise<number> {
  const result: unknown[] = await tx.manager.query(
    `UPDATE "products" SET "stock_quantity" = "stock_quantity" + $3, "updated_at" = now()
     WHERE "id" = $1 AND "organization_id" = $2 RETURNING "stock_quantity"`,
    [productId, tx.organizationId, delta],
  );
  // TypeORM returns [rows, count] for UPDATE ... RETURNING on PostgreSQL.
  const row = (result[0] as { stock_quantity: number }[])[0];
  if (!row) throw notFound('Produto não encontrado.');
  await recordMovement(tx, productId, delta, row.stock_quantity, info);
  return row.stock_quantity;
}

/** Current balance with the product row locked until the transaction ends. */
async function lockBalance(tx: RequestContext, productId: string): Promise<number> {
  const rows: { stock_quantity: number }[] = await tx.manager.query(
    `SELECT "stock_quantity" FROM "products" WHERE "id" = $1 AND "organization_id" = $2 FOR UPDATE`,
    [productId, tx.organizationId],
  );
  if (!rows[0]) throw notFound('Produto não encontrado.');
  return rows[0].stock_quantity;
}

/** Replaces the balance (stock count). */
export async function setStock(
  tx: RequestContext,
  productId: string,
  target: number,
  info: MovementInfo,
): Promise<number> {
  const current = await lockBalance(tx, productId);
  return changeStock(tx, productId, target - current, info);
}

export async function adjustStock(
  ctx: RequestContext,
  productId: string,
  input: z.output<typeof stockAdjustSchema>,
) {
  const balance = await ctx.transaction(async (tx) => {
    if (input.mode === 'set')
      return setStock(tx, productId, input.quantity, { type: 'adjustment', notes: input.notes });
    if (input.mode === 'out') {
      const current = await lockBalance(tx, productId);
      if (input.quantity > current)
        throw unprocessable(`Só há ${current} em estoque. Confira a quantidade da saída.`);
    }
    return changeStock(tx, productId, input.mode === 'in' ? input.quantity : -input.quantity, {
      type: input.mode,
      notes: input.notes,
    });
  });
  notifyStockChanged(ctx.organizationId);
  return { stockQuantity: balance };
}

export async function listMovements(
  ctx: RequestContext,
  productId: string,
  q: StockMovementListQuery,
) {
  await ctx.repo(Product).getById(productId);
  const qb = ctx.repo(StockMovement).qb('m').andWhere('m.productId = :productId', { productId });
  return paginate(
    qb,
    { ...q, order: 'desc' },
    { createdAt: 'm.createdAt' },
    { key: 'createdAt', order: 'desc' },
  );
}
