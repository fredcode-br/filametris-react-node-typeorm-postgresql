import { MAX_STOCK } from '@filametris/shared';
import { In } from 'typeorm';
import { dataSource } from '../../database/data-source.js';
import { RequestContext } from '../../lib/context.js';
import { logger } from '../../lib/logger.js';
import { Product } from '../products/product.entity.js';
import { notifyStockChanged } from '../stock/stock-events.js';
import { changeStock } from '../stock/stock.service.js';
import { MlApiError, MlClient, MlReauthError, type MlItem, type MlOrder } from './ml-client.js';
import { MlConnection } from './ml-connection.entity.js';
import { MlListing } from './ml-listing.entity.js';
import { MlOrderItem } from './ml-order-item.entity.js';

/** Orders may take a while to show up in the search, so each read goes back a little. */
const ORDER_OVERLAP_MS = 30 * 60_000;
/** Shipment states in which the piece is still with the seller. */
const NOT_SHIPPED = ['pending', 'handling', 'ready_to_ship', 'cancelled'];
const MAX_ATTEMPTS_WAITING_SALE = 3;

const systemContext = (organizationId: string) =>
  new RequestContext(
    { userId: '', organizationId, role: 'system', timezone: 'America/Sao_Paulo' },
    dataSource.manager,
  );

const truncate = (s: string) => s.slice(0, 500);

// ─── Reading listings ────────────────────────────────────────────────────────

/** Quantity of the listing (or of one variation). Null when the variation no longer exists. */
export function remoteQuantity(item: MlItem, variationId: string): number | null {
  if (!variationId) return item.variations?.length ? null : item.available_quantity;
  return item.variations?.find((v) => String(v.id) === variationId)?.available_quantity ?? null;
}

export const isFullItem = (item: MlItem) => item.shipping?.logistic_type === 'fulfillment';

const skuOf = (x: Pick<MlItem, 'attributes' | 'seller_custom_field'>) =>
  (
    x.attributes?.find((a) => a.id === 'SELLER_SKU')?.value_name ||
    x.seller_custom_field ||
    ''
  ).trim() || null;

/** Reads every listing of the account into ml_listings. Links are never changed here. */
export async function importListings(ctx: RequestContext, connection: MlConnection) {
  const client = new MlClient(connection.id);
  const repo = ctx.repo(MlListing);
  const known = await repo.find();
  const ids = new Set([
    ...(await client.itemIds(connection.mlUserId)),
    ...known.map((l) => l.itemId),
  ]);
  const { items, missing } = await client.items([...ids]);
  const read = new Set(items.map((i) => i.id));
  const byKey = new Map(known.map((l) => [`${l.itemId}/${l.variationId}`, l]));
  const seen = new Set<string>();
  const rows: MlListing[] = [];
  for (const item of items) {
    const variations = item.variations?.length ? item.variations : [null];
    for (const v of variations) {
      const variationId = v ? String(v.id) : '';
      const key = `${item.id}/${variationId}`;
      const existing = byKey.get(key);
      seen.add(key);
      if (!existing && item.status === 'closed') continue;
      const row = existing ?? repo.create({ itemId: item.id, variationId, mlQuantity: 0 });
      row.title = item.title.slice(0, 255);
      row.variationName =
        v?.attribute_combinations
          ?.map((a) => `${a.name ?? a.id}: ${a.value_name ?? '—'}`)
          .join(', ')
          .slice(0, 255) ?? null;
      row.sku = ((v && skuOf(v)) ?? skuOf(item))?.slice(0, 120) ?? null;
      row.permalink = item.permalink ?? null;
      row.status = item.status;
      row.isFull = isFullItem(item);
      // Linked listings keep the expected quantity; the push step compares it with the real one.
      if (!row.productId) row.mlQuantity = v ? v.available_quantity : item.available_quantity;
      rows.push(row);
    }
  }
  // Variations removed (or listings deleted) at Mercado Livre.
  for (const l of known) {
    // Listings that could not be read this time stay as they are.
    if (!read.has(l.itemId) && !missing.has(l.itemId)) continue;
    if (!seen.has(`${l.itemId}/${l.variationId}`)) {
      l.status = 'closed';
      rows.push(l);
    }
  }
  for (const row of rows) {
    // Column-level update: a push running in parallel must not be overwritten.
    if (row.id)
      await dataSource.getRepository(MlListing).update(row.id, {
        title: row.title,
        variationName: row.variationName,
        sku: row.sku,
        permalink: row.permalink,
        status: row.status,
        isFull: row.isFull,
        ...(row.productId ? {} : { mlQuantity: row.mlQuantity }),
      });
    else await repo.save(row);
  }
  return rows.length;
}

// ─── Sales → stock ───────────────────────────────────────────────────────────

interface OrderLine {
  itemId: string;
  variationId: string;
  quantity: number;
}

function orderLines(order: MlOrder): OrderLine[] {
  const lines = new Map<string, OrderLine>();
  for (const { item, quantity } of order.order_items) {
    const variationId = item.variation_id ? String(item.variation_id) : '';
    const key = `${item.id}/${variationId}`;
    const line = lines.get(key);
    if (line) line.quantity += quantity;
    else lines.set(key, { itemId: item.id, variationId, quantity });
  }
  return [...lines.values()];
}

/**
 * Applies one order to the stock. Safe to call again with the same order.
 * Returns whether the stock changed.
 */
async function applyOrder(ctx: RequestContext, client: MlClient, order: MlOrder) {
  let changed = false;
  const cancelled = order.status === 'cancelled' || order.status === 'invalid';
  const orderId = String(order.id);
  let shipment: Awaited<ReturnType<MlClient['shipment']>> | undefined;
  const getShipment = async () =>
    (shipment ??= order.shipping?.id ? await client.shipment(order.shipping.id) : null);

  for (const line of orderLines(order)) {
    const key = { orderId, itemId: line.itemId, variationId: line.variationId };
    const handled = await ctx.repo(MlOrderItem).findOne({ where: key });

    if (handled) {
      if (!cancelled || handled.status !== 'applied') continue;
      const shipped =
        order.tags?.includes('delivered') ||
        !NOT_SHIPPED.includes((await getShipment())?.status ?? 'pending');
      await ctx.transaction(async (tx) => {
        const next = shipped ? 'kept' : 'reverted';
        const updated = await tx.manager
          .getRepository(MlOrderItem)
          .update({ id: handled.id, status: 'applied' }, { status: next });
        if (!updated.affected || shipped) return;
        if (!handled.productId) return;
        await changeStock(tx, handled.productId, handled.quantity, {
          type: 'ml_cancel',
          mlOrderId: orderId,
        });
        changed = true;
      });
      continue;
    }

    const listing = await ctx
      .repo(MlListing)
      .findOne({ where: { itemId: line.itemId, variationId: line.variationId } });
    // Sales before the link are already in the starting quantity.
    if (!listing?.productId || !listing.linkedAt) continue;
    if (new Date(order.date_created) < listing.linkedAt) continue;
    const ignored = cancelled || (await getShipment())?.logistic_type === 'fulfillment';

    await ctx.transaction(async (tx) => {
      const inserted = await tx.manager
        .createQueryBuilder()
        .insert()
        .into(MlOrderItem)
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
      // The product is locked before its listings, like everywhere else: Shopee's round may be
      // changing the same product now.
      await changeStock(tx, listing.productId!, -line.quantity, {
        type: 'ml_sale',
        mlOrderId: orderId,
      });
      await tx.manager
        .getRepository(MlListing)
        .decrement({ id: listing.id }, 'mlQuantity', line.quantity);
      changed = true;
    });
  }
  return changed;
}

async function pullOrders(ctx: RequestContext, client: MlClient, connection: MlConnection) {
  const startedAt = new Date();
  const from = new Date(connection.ordersCursor.getTime() - ORDER_OVERLAP_MS);
  let changed = false;
  try {
    for (const order of await client.ordersUpdatedSince(connection.mlUserId, from))
      changed = (await applyOrder(ctx, client, order)) || changed;
  } finally {
    // The same product may be for sale in other channels.
    if (changed) notifyStockChanged(ctx.organizationId);
  }
  await dataSource.getRepository(MlConnection).update(connection.id, { ordersCursor: startedAt });
}

// ─── Stock → listings ────────────────────────────────────────────────────────

async function pushListing(ctx: RequestContext, client: MlClient, listing: MlListing) {
  const listings = dataSource.getRepository(MlListing);
  const stop = (status: Partial<MlListing>, lastError: string) =>
    listings.update(listing.id, { ...status, pushPending: false, lastError });

  const item = await client.item(listing.itemId);
  const remote = remoteQuantity(item, listing.variationId);
  if (item.status === 'closed' || remote === null)
    return stop({ status: 'closed' }, 'O anúncio foi encerrado no Mercado Livre.');
  if (isFullItem(item))
    return stop(
      { isFull: true, status: item.status },
      'Anúncio no Full: o estoque fica no Mercado Livre e não pode ser alterado por aqui.',
    );

  // Fewer units than expected: a sale happened and its order has not reached us yet. Sending our
  // number now would put the sold unit back on sale, so wait a little for the order.
  if (remote < listing.mlQuantity && listing.attempts < MAX_ATTEMPTS_WAITING_SALE) {
    await listings.update(listing.id, {
      attempts: listing.attempts + 1,
      nextAttemptAt: new Date(Date.now() + 60_000),
    });
    return;
  }

  const product = await ctx.repo(Product).getById(listing.productId!);
  const target = Math.min(MAX_STOCK, Math.max(0, product.stockQuantity));
  if (remote !== target) await client.setQuantity(item, listing.variationId, target);
  await listings.update(listing.id, {
    mlQuantity: target,
    // Mercado Livre pauses listings without stock and reactivates them when stock comes back.
    status:
      remote === target || !['active', 'paused'].includes(item.status)
        ? item.status
        : target === 0
          ? 'paused'
          : remote === 0
            ? 'active'
            : item.status,
    lastPushedAt: new Date(),
    lastError: null,
    attempts: 0,
    nextAttemptAt: null,
  });
  // Stays pending when the stock changed (or the link moved) during the request.
  await dataSource.query(
    `UPDATE "ml_listings" l SET "push_pending" = false FROM "products" p
     WHERE l."id" = $1 AND p."id" = l."product_id" AND p."id" = $2 AND p."stock_quantity" = $3`,
    [listing.id, product.id, product.stockQuantity],
  );
}

async function pushPending(ctx: RequestContext, client: MlClient) {
  const due = await ctx
    .repo(MlListing)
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
      if (err instanceof MlReauthError) throw err;
      const message = err instanceof MlApiError ? err.message : 'Falha ao atualizar o anúncio.';
      if (!(err instanceof MlApiError))
        logger.error({ err, listing: listing.id }, 'Falha ao atualizar anúncio');
      await dataSource.getRepository(MlListing).update(listing.id, {
        lastError: truncate(message),
        attempts: listing.attempts + 1,
        nextAttemptAt: new Date(Date.now() + Math.min(60, 2 ** listing.attempts) * 60_000),
      });
      // Asked to slow down: leave the rest for the next round.
      if (err instanceof MlApiError && err.status === 429) return;
    }
  }
}

// ─── Round ───────────────────────────────────────────────────────────────────

const running = new Map<string, Promise<void>>();

async function syncOnce(organizationId: string) {
  const connections = dataSource.getRepository(MlConnection);
  const connection = await connections.findOneBy({ organizationId });
  if (!connection || connection.status !== 'active' || !connection.syncEnabled) return;
  const ctx = systemContext(organizationId);
  const client = new MlClient(connection.id);
  try {
    // Sales first: the quantities sent afterwards already discount them.
    await pullOrders(ctx, client, connection);
    await pushPending(ctx, client);
    await connections.update(connection.id, { lastSyncAt: new Date(), lastError: null });
  } catch (err) {
    if (err instanceof MlReauthError) return; // already recorded in the connection
    if (!(err instanceof MlApiError))
      logger.error({ err, organizationId }, 'Falha na sincronização');
    await connections.update(connection.id, {
      lastError: truncate(
        err instanceof MlApiError ? err.message : 'Falha inesperada na sincronização.',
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
    .getRepository(MlListing)
    .update(
      { organizationId, status: In(['active', 'paused', 'under_review', 'inactive']) },
      { pushPending: true, attempts: 0, nextAttemptAt: null },
    );
}
