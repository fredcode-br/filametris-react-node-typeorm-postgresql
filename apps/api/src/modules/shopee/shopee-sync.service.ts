import { MAX_STOCK } from '@filametris/shared';
import { Not } from 'typeorm';
import { dataSource } from '../../database/data-source.js';
import { RequestContext } from '../../lib/context.js';
import { logger } from '../../lib/logger.js';
import { Product } from '../products/product.entity.js';
import { notifyStockChanged } from '../stock/stock-events.js';
import { changeStock } from '../stock/stock.service.js';
import {
  ShopeeApiError,
  ShopeeClient,
  ShopeeReauthError,
  type ShopeeOrder,
} from './shopee-client.js';
import { ShopeeConnection } from './shopee-connection.entity.js';
import { ShopeeListing } from './shopee-listing.entity.js';
import { ShopeeOrderItem } from './shopee-order-item.entity.js';

/** Orders may take a while to show up in the search, so each read goes back a little. */
const ORDER_OVERLAP_MS = 30 * 60_000;
const MAX_ATTEMPTS_WAITING_SALE = 3;

const systemContext = (organizationId: string) =>
  new RequestContext(
    { userId: '', organizationId, role: 'system', timezone: 'America/Sao_Paulo' },
    dataSource.manager,
  );

const truncate = (s: string) => s.slice(0, 500);

// ─── Reading listings ────────────────────────────────────────────────────────

/** Reads every listing of the shop into shopee_listings. Links are never changed here. */
export async function importListings(ctx: RequestContext, connection: ShopeeConnection) {
  const client = new ShopeeClient(connection.id);
  const repo = ctx.repo(ShopeeListing);
  const known = await repo.find();
  const current = new Set(await client.itemIds());
  const { items, missing } = await client.items([
    ...new Set([...current, ...known.map((l) => l.itemId)]),
  ]);
  const read = new Set(items.map((i) => i.id));
  const byKey = new Map(known.map((l) => [`${l.itemId}/${l.variationId}`, l]));
  const seen = new Set<string>();
  const rows: ShopeeListing[] = [];
  for (const item of items) {
    for (const v of item.variations) {
      const key = `${item.id}/${v.id}`;
      const existing = byKey.get(key);
      seen.add(key);
      if (!existing && item.status === 'closed') continue;
      const row =
        existing ?? repo.create({ itemId: item.id, variationId: v.id, remoteQuantity: 0 });
      row.title = item.title.slice(0, 255);
      row.variationName = v.name?.slice(0, 255) ?? null;
      row.sku = v.sku?.slice(0, 120) ?? null;
      row.permalink = `https://shopee.com.br/product/${connection.shopId}/${item.id}`;
      row.status = item.status;
      row.isFull = v.isFull;
      // Linked listings keep the expected quantity; the push step compares it with the real one.
      if (!row.productId) row.remoteQuantity = v.quantity;
      rows.push(row);
    }
  }
  for (const l of known) {
    // Listings that could not be read this time stay as they are.
    const deleted = missing.has(l.itemId) && !current.has(l.itemId);
    if (!read.has(l.itemId) && !deleted) continue;
    if (!seen.has(`${l.itemId}/${l.variationId}`)) {
      l.status = 'closed';
      rows.push(l);
    }
  }
  for (const row of rows) {
    // Column-level update: a push running in parallel must not be overwritten.
    if (row.id)
      await dataSource.getRepository(ShopeeListing).update(row.id, {
        title: row.title,
        variationName: row.variationName,
        sku: row.sku,
        permalink: row.permalink,
        status: row.status,
        isFull: row.isFull,
        ...(row.productId ? {} : { remoteQuantity: row.remoteQuantity }),
      });
    else await repo.save(row);
  }
  return rows.length;
}

// ─── Sales → stock ───────────────────────────────────────────────────────────

interface OrderLine {
  itemId: string;
  variationId: string;
  /** Units still in the order, without the cancelled ones. */
  quantity: number;
}

function orderLines(order: ShopeeOrder): OrderLine[] {
  const cancelled = order.order_status === 'CANCELLED';
  const lines = new Map<string, OrderLine>();
  for (const i of order.item_list ?? []) {
    const itemId = String(i.item_id);
    const variationId = i.model_id ? String(i.model_id) : '';
    const quantity = cancelled
      ? 0
      : Math.max(0, i.model_quantity_purchased - (i.cancelled_qty ?? 0));
    const key = `${itemId}/${variationId}`;
    const line = lines.get(key);
    if (line) line.quantity += quantity;
    else lines.set(key, { itemId, variationId, quantity });
  }
  return [...lines.values()];
}

/**
 * Applies one order to the stock. Safe to call again with the same order.
 * Returns whether the stock changed.
 */
async function applyOrder(ctx: RequestContext, order: ShopeeOrder) {
  const orderSn = order.order_sn;
  const cancelled = order.order_status === 'CANCELLED';
  const shipped = !!order.pickup_done_time;
  let changed = false;

  for (const line of orderLines(order)) {
    const key = { orderSn, itemId: line.itemId, variationId: line.variationId };
    const handled = await ctx.repo(ShopeeOrderItem).findOne({ where: key });

    if (handled) {
      if (handled.status !== 'applied' || line.quantity >= handled.quantity) continue;
      if (shipped && !cancelled) continue;
      const back = handled.quantity - line.quantity;
      await ctx.transaction(async (tx) => {
        const updated = await tx.manager
          .getRepository(ShopeeOrderItem)
          .update(
            { id: handled.id, status: 'applied', quantity: handled.quantity },
            shipped
              ? { status: 'kept' }
              : line.quantity === 0
                ? { status: 'reverted' }
                : { quantity: line.quantity },
          );
        if (!updated.affected || shipped || !handled.productId) return;
        await changeStock(tx, handled.productId, back, {
          type: 'shopee_cancel',
          shopeeOrderSn: orderSn,
        });
        changed = true;
      });
      continue;
    }

    const listings = await ctx.repo(ShopeeListing).find({ where: { itemId: line.itemId } });
    // Listings without variations may come with the id of a default variation in the order.
    const listing =
      listings.find((l) => l.variationId === line.variationId) ??
      listings.find((l) => l.variationId === '');
    // Sales before the link are already in the starting quantity. Order times have no
    // milliseconds: when in doubt the sale counts (a unit less on sale, never one sold twice).
    if (!listing?.productId || !listing.linkedAt) continue;
    if (order.create_time * 1000 + 999 < listing.linkedAt.getTime()) continue;
    const ignored = line.quantity === 0 || order.fulfillment_flag === 'fulfilled_by_shopee';

    await ctx.transaction(async (tx) => {
      const inserted = await tx.manager
        .createQueryBuilder()
        .insert()
        .into(ShopeeOrderItem)
        .values({
          ...key,
          organizationId: ctx.organizationId,
          productId: listing.productId,
          quantity: line.quantity,
          status: ignored ? 'ignored' : 'applied',
        })
        .orIgnore()
        .returning('id')
        .execute();
      if (ignored || !(inserted.raw as unknown[]).length) return;
      // The product is locked before its listings, like everywhere else: Mercado Livre's round may
      // be changing the same product now.
      await changeStock(tx, listing.productId!, -line.quantity, {
        type: 'shopee_sale',
        shopeeOrderSn: orderSn,
      });
      await tx.manager
        .getRepository(ShopeeListing)
        .decrement({ id: listing.id }, 'remoteQuantity', line.quantity);
      changed = true;
    });
  }
  return changed;
}

async function pullOrders(ctx: RequestContext, client: ShopeeClient, connection: ShopeeConnection) {
  const startedAt = new Date();
  const from = new Date(connection.ordersCursor.getTime() - ORDER_OVERLAP_MS);
  let changed = false;
  try {
    for (const order of await client.ordersUpdatedSince(from))
      changed = (await applyOrder(ctx, order)) || changed;
  } finally {
    // The same product may be for sale in other channels.
    if (changed) notifyStockChanged(ctx.organizationId);
  }
  await dataSource
    .getRepository(ShopeeConnection)
    .update(connection.id, { ordersCursor: startedAt });
}

// ─── Stock → listings ────────────────────────────────────────────────────────

async function pushListing(ctx: RequestContext, client: ShopeeClient, listing: ShopeeListing) {
  const listings = dataSource.getRepository(ShopeeListing);
  const stop = (status: Partial<ShopeeListing>, lastError: string) =>
    listings.update(listing.id, { ...status, pushPending: false, lastError });

  const item = await client.item(listing.itemId);
  const remote = item?.variations.find((v) => v.id === listing.variationId);
  if (!item || !remote || item.status === 'closed')
    return stop({ status: 'closed' }, 'O anúncio foi excluído na Shopee.');
  if (remote.isFull)
    return stop(
      { isFull: true, status: item.status },
      'O estoque deste anúncio fica no depósito da Shopee e não pode ser alterado por aqui.',
    );

  // Fewer units than expected: a sale happened and its order has not reached us yet. Sending our
  // number now would put the sold unit back on sale, so wait a little for the order.
  if (remote.quantity < listing.remoteQuantity && listing.attempts < MAX_ATTEMPTS_WAITING_SALE) {
    await listings.update(listing.id, {
      attempts: listing.attempts + 1,
      nextAttemptAt: new Date(Date.now() + 60_000),
    });
    return;
  }

  const product = await ctx.repo(Product).getById(listing.productId!);
  const target = Math.min(MAX_STOCK, Math.max(0, product.stockQuantity));
  if (remote.quantity !== target) {
    if (target < remote.minimum)
      throw new ShopeeApiError(
        200,
        'promotion_stock',
        `A Shopee reservou ${remote.minimum} un. para uma promoção e não aceita menos que isso. Reduza a promoção na Shopee.`,
      );
    await client.setQuantity(item.id, remote, target);
  }
  await listings.update(listing.id, {
    remoteQuantity: target,
    status: item.status,
    lastPushedAt: new Date(),
    lastError: null,
    attempts: 0,
    nextAttemptAt: null,
  });
  // Stays pending when the stock changed (or the link moved) during the request.
  await dataSource.query(
    `UPDATE "shopee_listings" l SET "push_pending" = false FROM "products" p
     WHERE l."id" = $1 AND p."id" = l."product_id" AND p."id" = $2 AND p."stock_quantity" = $3`,
    [listing.id, product.id, product.stockQuantity],
  );
}

async function pushPending(ctx: RequestContext, client: ShopeeClient) {
  const due = await ctx
    .repo(ShopeeListing)
    .qb('l')
    .andWhere('l.pushPending = true AND l.productId IS NOT NULL')
    .andWhere('(l.nextAttemptAt IS NULL OR l.nextAttemptAt <= now())')
    .orderBy('l.updatedAt', 'ASC')
    .take(200)
    .getMany();
  for (const listing of due) {
    try {
      await pushListing(ctx, client, listing);
    } catch (err) {
      if (err instanceof ShopeeReauthError) throw err;
      const known = err instanceof ShopeeApiError;
      if (!known) logger.error({ err, listing: listing.id }, 'Falha ao atualizar anúncio');
      await dataSource.getRepository(ShopeeListing).update(listing.id, {
        lastError: truncate(known ? err.message : 'Falha ao atualizar o anúncio.'),
        attempts: listing.attempts + 1,
        nextAttemptAt: new Date(Date.now() + Math.min(60, 2 ** listing.attempts) * 60_000),
      });
      // Asked to slow down: leave the rest for the next round.
      if (known && err.rateLimited) return;
    }
  }
}

// ─── Round ───────────────────────────────────────────────────────────────────

const running = new Map<string, Promise<void>>();

async function syncOnce(organizationId: string) {
  const connections = dataSource.getRepository(ShopeeConnection);
  const connection = await connections.findOneBy({ organizationId });
  if (!connection || connection.status !== 'active' || !connection.syncEnabled) return;
  const ctx = systemContext(organizationId);
  const client = new ShopeeClient(connection.id);
  try {
    // Sales first: the quantities sent afterwards already discount them.
    await pullOrders(ctx, client, connection);
    await pushPending(ctx, client);
    await connections.update(connection.id, { lastSyncAt: new Date(), lastError: null });
  } catch (err) {
    if (err instanceof ShopeeReauthError) return; // already recorded in the connection
    if (!(err instanceof ShopeeApiError))
      logger.error({ err, organizationId }, 'Falha na sincronização');
    await connections.update(connection.id, {
      lastError: truncate(
        err instanceof ShopeeApiError ? err.message : 'Falha inesperada na sincronização.',
      ),
    });
  }
}

/** One round: reads new sales, then updates listings. Rounds of an organization never overlap. */
export function syncOrganization(organizationId: string): Promise<void> {
  const previous = running.get(organizationId) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(() => syncOnce(organizationId))
    .finally(() => {
      if (running.get(organizationId) === next) running.delete(organizationId);
    });
  running.set(organizationId, next);
  return next;
}

/** Marks every linked listing to be checked and updated in the next round. */
export async function markAllPending(organizationId: string) {
  await dataSource
    .getRepository(ShopeeListing)
    .update(
      { organizationId, status: Not('closed') },
      { pushPending: true, attempts: 0, nextAttemptAt: null },
    );
}
