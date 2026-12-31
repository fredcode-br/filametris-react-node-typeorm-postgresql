import { randomBytes } from 'node:crypto';
import type { shopeeLinkSchema } from '@filametris/shared';
import jwt from 'jsonwebtoken';
import { Not } from 'typeorm';
import type { z } from 'zod';
import { env } from '../../config/env.js';
import { dataSource } from '../../database/data-source.js';
import { RequestContext } from '../../lib/context.js';
import { AppError, conflict, notFound, unprocessable } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { audit } from '../audit/audit.service.js';
import { Product } from '../products/product.entity.js';
import { StockMovement } from '../stock/stock-movement.entity.js';
import { setStock } from '../stock/stock.service.js';
import {
  ShopeeApiError,
  ShopeeClient,
  ShopeeReauthError,
  applyTokens,
  exchangeCode,
  fetchShop,
} from './shopee-client.js';
import { ShopeeConnection } from './shopee-connection.entity.js';
import { ShopeeListing } from './shopee-listing.entity.js';
import { importListings, markAllPending, syncOrganization } from './shopee-sync.service.js';

export const OAUTH_COOKIE = 'fm_shopee_oauth';
export const OAUTH_TTL_SECONDS = 600;
const OAUTH_AUDIENCE = 'filametris-shopee-oauth';

const base = () => `${env.API_PUBLIC_URL.replace(/\/$/, '')}/api/v1/integrations/shopee`;
const redirectUri = () => `${base()}/callback`;

export const isShopeeConfigured = () => !!env.SHOPEE_PARTNER_ID && !!env.SHOPEE_PARTNER_KEY;

function assertConfigured() {
  if (!isShopeeConfigured())
    throw unprocessable(
      'O aplicativo da Shopee ainda não foi configurado no servidor (SHOPEE_PARTNER_ID e SHOPEE_PARTNER_KEY).',
    );
}

/** Shows Shopee failures as readable errors instead of "internal error". */
async function readable<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ShopeeReauthError) throw conflict(err.message);
    if (err instanceof ShopeeApiError) throw new AppError(502, 'SHOPEE', err.message);
    throw err;
  }
}

async function requireConnection(ctx: RequestContext) {
  const c = await ctx.repo(ShopeeConnection).findOne({});
  if (!c || c.status === 'disconnected')
    throw conflict('Conecte sua loja da Shopee em Configurações › Integrações.');
  if (c.status === 'reauth_required') throw conflict(new ShopeeReauthError().message);
  return c;
}

export async function getStatus(ctx: RequestContext) {
  const c = await ctx.repo(ShopeeConnection).findOne({});
  return {
    configured: isShopeeConfigured(),
    /** Values to paste in the Shopee application. */
    redirectUri: redirectUri(),
    notificationsUrl: `${base()}/notifications`,
    connection:
      c && c.status !== 'disconnected'
        ? {
            nickname: c.shopName,
            shopId: c.shopId,
            authorizationExpiresAt: c.authorizationExpiresAt,
            status: c.status,
            syncEnabled: c.syncEnabled,
            lastSyncAt: c.lastSyncAt,
            lastError: c.lastError,
          }
        : null,
  };
}

// ─── Authorization ───────────────────────────────────────────────────────────

/**
 * The state stays in a signed httpOnly cookie, so only the browser that started the authorization
 * (with a signed-in user) can finish it.
 */
export function startAuthorization(ctx: RequestContext) {
  assertConfigured();
  const state = randomBytes(24).toString('base64url');
  const url = new URL('/auth', env.SHOPEE_AUTH_URL);
  url.search = new URLSearchParams({
    partner_id: env.SHOPEE_PARTNER_ID!,
    auth_type: 'seller',
    redirect_uri: redirectUri(),
    response_type: 'code',
    state,
  }).toString();
  const cookie = jwt.sign(
    { sub: ctx.userId, org: ctx.organizationId, state },
    env.JWT_ACCESS_SECRET,
    { algorithm: 'HS256', expiresIn: OAUTH_TTL_SECONDS, audience: OAUTH_AUDIENCE },
  );
  return { url: url.toString(), cookie };
}

/** Finishes the authorization. Returns the message for the settings page when it fails. */
export async function finishAuthorization(
  cookie: string | undefined,
  query: { code?: string; state?: string; shop_id?: string; main_account_id?: string },
  ip: string | null,
): Promise<
  { ok: true } | { ok: false; reason: 'expired' | 'denied' | 'in_use' | 'many_shops' | 'failed' }
> {
  let claims: { sub: string; org: string; state: string };
  try {
    claims = jwt.verify(cookie ?? '', env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      audience: OAUTH_AUDIENCE,
    }) as typeof claims;
  } catch {
    return { ok: false, reason: 'expired' };
  }
  if (!query.state || query.state !== claims.state) return { ok: false, reason: 'expired' };
  if (!query.code || (!query.shop_id && !query.main_account_id))
    return { ok: false, reason: 'denied' };

  try {
    const tokens = await exchangeCode(query.code, {
      shopId: query.shop_id,
      mainAccountId: query.main_account_id,
    });
    // A main account may authorize many shops at once; an organization has only one.
    if (!query.shop_id && tokens.shop_id_list?.length !== 1)
      return { ok: false, reason: 'many_shops' };
    const shopId = query.shop_id ?? String(tokens.shop_id_list![0]);
    const shop = await fetchShop({ token: tokens.access_token, shopId });
    const ctx = new RequestContext(
      { userId: claims.sub, organizationId: claims.org, role: '', timezone: 'America/Sao_Paulo' },
      dataSource.manager,
      ip,
    );
    const taken = await dataSource
      .getRepository(ShopeeConnection)
      .existsBy({ shopId, organizationId: Not(claims.org) });
    if (taken) return { ok: false, reason: 'in_use' };
    await ctx.transaction(async (tx) => {
      const repo = tx.repo(ShopeeConnection);
      const existing = await repo.findOne({});
      const c = existing ?? repo.create({ syncEnabled: true });
      if (existing?.shopId !== shopId) {
        // Another shop: its listings and sales have nothing to do with the previous ones. The same
        // shop keeps its links, even when authorized through another Shopee application.
        await tx.manager.getRepository(ShopeeListing).delete({ organizationId: claims.org });
        c.ordersCursor = new Date();
      }
      c.shopId = shopId;
      c.partnerId = env.SHOPEE_PARTNER_ID!;
      c.shopName = (shop.shop_name || `Loja ${shopId}`).slice(0, 120);
      c.authorizationExpiresAt = shop.expire_time ? new Date(shop.expire_time * 1000) : null;
      c.status = 'active';
      c.lastError = null;
      applyTokens(c, tokens);
      const saved = await repo.save(c);
      await audit(tx, 'shopee_connection', saved.id, 'status', { status: 'connected' });
    });
    await markAllPending(claims.org);
    return { ok: true };
  } catch (err) {
    logger.error({ err }, 'Falha ao conectar a Shopee');
    return { ok: false, reason: 'failed' };
  }
}

/** Forgets the tokens. Links are kept: reconnecting the same shop continues from there. */
export async function disconnect(ctx: RequestContext) {
  const c = await ctx.repo(ShopeeConnection).findOne({});
  if (!c) throw notFound('Nenhuma loja conectada.');
  await dataSource.getRepository(ShopeeConnection).update(c.id, {
    accessTokenEnc: null,
    refreshTokenEnc: null,
    tokenExpiresAt: null,
    status: 'disconnected',
    lastError: null,
  });
  await audit(ctx, 'shopee_connection', c.id, 'status', { status: 'disconnected' });
}

export async function updateSettings(ctx: RequestContext, input: { syncEnabled: boolean }) {
  const c = await requireConnection(ctx);
  await dataSource.getRepository(ShopeeConnection).update(c.id, input);
  await audit(ctx, 'shopee_connection', c.id, 'update', input);
  if (input.syncEnabled) await markAllPending(ctx.organizationId);
  return getStatus(ctx);
}

export async function findOrganizationByShop(shopId: string) {
  const c = await dataSource
    .getRepository(ShopeeConnection)
    .findOneBy({ shopId, status: 'active', syncEnabled: true });
  return c?.organizationId ?? null;
}

// ─── Listings ────────────────────────────────────────────────────────────────

export async function listListings(ctx: RequestContext, productId?: string) {
  const listings = await ctx.repo(ShopeeListing).find({
    where: productId ? { productId } : {},
    relations: { product: true },
    order: { title: 'ASC', variationId: 'ASC' },
  });
  // Suggests the product with the same SKU.
  const skus = [
    ...new Set(listings.filter((l) => !l.product && l.sku).map((l) => l.sku!.toUpperCase())),
  ];
  const bySku = new Map<string, Product>();
  if (skus.length) {
    const products = await ctx
      .repo(Product)
      .qb('p')
      .andWhere('p.archivedAt IS NULL AND upper(p.sku) IN (:...skus)', { skus })
      .getMany();
    for (const p of products) bySku.set(p.sku!.toUpperCase(), p);
  }
  const ref = (p: Product | null | undefined) =>
    p ? { id: p.id, name: p.name, sku: p.sku, stockQuantity: p.stockQuantity } : null;
  return listings
    .filter((l) => l.productId || l.status !== 'closed')
    .map(({ product, ...l }) => ({
      ...l,
      product: ref(product),
      suggestedProduct: l.productId || !l.sku ? null : ref(bySku.get(l.sku.toUpperCase())),
    }));
}

export async function refreshListings(ctx: RequestContext) {
  const c = await requireConnection(ctx);
  await readable(() => importListings(ctx, c));
  return listListings(ctx);
}

export async function linkListing(
  ctx: RequestContext,
  id: string,
  input: z.output<typeof shopeeLinkSchema>,
) {
  const c = await requireConnection(ctx);
  const listing = await ctx.repo(ShopeeListing).getById(id, {}, 'Anúncio não encontrado.');
  await ctx.repo(Product).getById(input.productId, {}, 'Produto não encontrado.');
  // Taken before reading the quantity: a sale in between may be discounted twice (a unit less
  // on sale), never lost (a unit sold twice).
  const linkedAt = new Date();
  const item = await readable(() => new ShopeeClient(c.id).item(listing.itemId));
  const variation = item?.variations.find((v) => v.id === listing.variationId);
  if (!item || !variation || item.status === 'closed')
    throw unprocessable('Este anúncio foi excluído na Shopee. Atualize a lista.');
  if (variation.isFull)
    throw unprocessable(
      'O estoque deste anúncio fica no depósito da Shopee e não pode ser sincronizado.',
    );
  if (variation.locations.length > 1)
    throw unprocessable(
      'Este anúncio tem estoque em mais de um depósito, e a sincronização só funciona com um.',
    );
  const quantity = variation.quantity;

  await ctx.transaction(async (tx) => {
    // Before the listing: whoever changes the stock locks the product first.
    if (input.source === 'shopee')
      await setStock(tx, input.productId, quantity, {
        type: 'shopee_import',
        notes: listing.itemId,
      });
    await tx.manager.getRepository(ShopeeListing).update(listing.id, {
      productId: input.productId,
      linkedAt,
      remoteQuantity: quantity,
      status: item.status,
      pushPending: true,
      attempts: 0,
      nextAttemptAt: null,
      lastError: null,
    });
    await audit(tx, 'shopee_listing', id, 'update', { ...input, quantity });
  });
}

/**
 * Links every listing whose SKU matches a product, when the starting quantity is not in doubt:
 * the product was never counted (uses the listing's quantity) or already has the same quantity.
 * The others are left for the user to decide one by one.
 */
export async function linkBySku(ctx: RequestContext) {
  const listings = await listListings(ctx);
  const candidates = listings.filter((l) => l.suggestedProduct && !l.isFull);
  let linked = 0;
  let skipped = 0;
  for (const productId of new Set(candidates.map((l) => l.suggestedProduct!.id))) {
    const group = candidates.filter((l) => l.suggestedProduct!.id === productId);
    const quantities = new Set(group.map((l) => l.remoteQuantity));
    const counted = await ctx.repo(StockMovement).exists({ productId });
    const stock = group[0]!.suggestedProduct!.stockQuantity;
    const clear = quantities.size === 1 && (!counted || quantities.has(stock));
    if (!clear) {
      skipped += group.length;
      continue;
    }
    for (const [i, l] of group.entries()) {
      await linkListing(ctx, l.id, {
        productId,
        source: !counted && i === 0 ? 'shopee' : 'filametris',
      });
      linked++;
    }
  }
  return { linked, skipped };
}

export async function unlinkListing(ctx: RequestContext, id: string) {
  const listing = await ctx.repo(ShopeeListing).getById(id, {}, 'Anúncio não encontrado.');
  await dataSource.getRepository(ShopeeListing).update(listing.id, {
    productId: null,
    linkedAt: null,
    pushPending: false,
    attempts: 0,
    nextAttemptAt: null,
    lastError: null,
  });
  await audit(ctx, 'shopee_listing', id, 'update', { unlinked: true });
}

/** "Sincronizar agora": checks every linked listing and waits for the result. */
export async function syncNow(ctx: RequestContext) {
  const c = await requireConnection(ctx);
  if (!c.syncEnabled) throw conflict('A sincronização está pausada. Ative-a antes.');
  await markAllPending(ctx.organizationId);
  await syncOrganization(ctx.organizationId);
  return getStatus(ctx);
}
