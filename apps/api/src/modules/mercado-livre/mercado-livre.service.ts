import { createHash, randomBytes } from 'node:crypto';
import type { mlLinkSchema } from '@filametris/shared';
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
  MlApiError,
  MlClient,
  MlReauthError,
  applyTokens,
  exchangeCode,
  fetchMe,
} from './ml-client.js';
import { MlConnection } from './ml-connection.entity.js';
import { MlListing } from './ml-listing.entity.js';
import {
  importListings,
  isFullItem,
  markAllPending,
  remoteQuantity,
  syncOrganization,
} from './ml-sync.service.js';

export const OAUTH_COOKIE = 'fm_ml_oauth';
export const OAUTH_TTL_SECONDS = 600;
const OAUTH_AUDIENCE = 'filametris-ml-oauth';

const base = () => `${env.API_PUBLIC_URL.replace(/\/$/, '')}/api/v1/integrations/mercado-livre`;
const redirectUri = () => `${base()}/callback`;

export const isMlConfigured = () => !!env.ML_CLIENT_ID && !!env.ML_CLIENT_SECRET;

function assertConfigured() {
  if (!isMlConfigured())
    throw unprocessable(
      'O aplicativo do Mercado Livre ainda não foi configurado no servidor (ML_CLIENT_ID e ML_CLIENT_SECRET).',
    );
}

/** Shows Mercado Livre failures as readable errors instead of "internal error". */
async function readable<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof MlReauthError) throw conflict(err.message);
    if (err instanceof MlApiError) throw new AppError(502, 'MERCADO_LIVRE', err.message);
    throw err;
  }
}

async function requireConnection(ctx: RequestContext) {
  const c = await ctx.repo(MlConnection).findOne({});
  if (!c || c.status === 'disconnected')
    throw conflict('Conecte sua conta do Mercado Livre em Configurações › Integrações.');
  if (c.status === 'reauth_required') throw conflict(new MlReauthError().message);
  return c;
}

export async function getStatus(ctx: RequestContext) {
  const c = await ctx.repo(MlConnection).findOne({});
  return {
    configured: isMlConfigured(),
    /** Values to paste in the Mercado Livre application. */
    redirectUri: redirectUri(),
    notificationsUrl: `${base()}/notifications`,
    connection:
      c && c.status !== 'disconnected'
        ? {
            nickname: c.nickname,
            mlUserId: c.mlUserId,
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
 * The state and the PKCE verifier stay in a signed httpOnly cookie, so only the browser that
 * started the authorization (with a signed-in user) can finish it.
 */
export function startAuthorization(ctx: RequestContext) {
  assertConfigured();
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const url = new URL('/authorization', env.ML_AUTH_URL);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: env.ML_CLIENT_ID!,
    redirect_uri: redirectUri(),
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString();
  const cookie = jwt.sign(
    { sub: ctx.userId, org: ctx.organizationId, state, verifier },
    env.JWT_ACCESS_SECRET,
    { algorithm: 'HS256', expiresIn: OAUTH_TTL_SECONDS, audience: OAUTH_AUDIENCE },
  );
  return { url: url.toString(), cookie };
}

/** Finishes the authorization. Returns the message for the settings page when it fails. */
export async function finishAuthorization(
  cookie: string | undefined,
  query: { code?: string; state?: string },
  ip: string | null,
): Promise<{ ok: true } | { ok: false; reason: 'expired' | 'denied' | 'in_use' | 'failed' }> {
  let claims: { sub: string; org: string; state: string; verifier: string };
  try {
    claims = jwt.verify(cookie ?? '', env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      audience: OAUTH_AUDIENCE,
    }) as typeof claims;
  } catch {
    return { ok: false, reason: 'expired' };
  }
  if (!query.state || query.state !== claims.state) return { ok: false, reason: 'expired' };
  if (!query.code) return { ok: false, reason: 'denied' };

  try {
    const tokens = await exchangeCode(query.code, redirectUri(), claims.verifier);
    const me = await fetchMe(tokens.access_token);
    const mlUserId = String(me.id);
    const ctx = new RequestContext(
      { userId: claims.sub, organizationId: claims.org, role: '', timezone: 'America/Sao_Paulo' },
      dataSource.manager,
      ip,
    );
    const taken = await dataSource
      .getRepository(MlConnection)
      .existsBy({ mlUserId, organizationId: Not(claims.org) });
    if (taken) return { ok: false, reason: 'in_use' };
    await ctx.transaction(async (tx) => {
      const repo = tx.repo(MlConnection);
      const existing = await repo.findOne({});
      const c = existing ?? repo.create({ syncEnabled: true });
      if (existing?.mlUserId !== mlUserId) {
        // Another account: its listings and sales have nothing to do with the previous ones.
        await tx.manager.getRepository(MlListing).delete({ organizationId: claims.org });
        c.ordersCursor = new Date();
      }
      c.mlUserId = mlUserId;
      c.nickname = me.nickname.slice(0, 120);
      c.status = 'active';
      c.lastError = null;
      applyTokens(c, tokens);
      const saved = await repo.save(c);
      await audit(tx, 'ml_connection', saved.id, 'status', { status: 'connected' });
    });
    await markAllPending(claims.org);
    return { ok: true };
  } catch (err) {
    logger.error({ err }, 'Falha ao conectar o Mercado Livre');
    return { ok: false, reason: 'failed' };
  }
}

/** Forgets the tokens. Links are kept: reconnecting the same account continues from there. */
export async function disconnect(ctx: RequestContext) {
  const c = await ctx.repo(MlConnection).findOne({});
  if (!c) throw notFound('Nenhuma conta conectada.');
  await dataSource.getRepository(MlConnection).update(c.id, {
    accessTokenEnc: null,
    refreshTokenEnc: null,
    tokenExpiresAt: null,
    status: 'disconnected',
    lastError: null,
  });
  await audit(ctx, 'ml_connection', c.id, 'status', { status: 'disconnected' });
}

export async function updateSettings(ctx: RequestContext, input: { syncEnabled: boolean }) {
  const c = await requireConnection(ctx);
  await dataSource.getRepository(MlConnection).update(c.id, input);
  await audit(ctx, 'ml_connection', c.id, 'update', input);
  if (input.syncEnabled) await markAllPending(ctx.organizationId);
  return getStatus(ctx);
}

export async function findOrganizationByMlUser(mlUserId: string) {
  const c = await dataSource
    .getRepository(MlConnection)
    .findOneBy({ mlUserId, status: 'active', syncEnabled: true });
  return c?.organizationId ?? null;
}

// ─── Listings ────────────────────────────────────────────────────────────────

export async function listListings(ctx: RequestContext, productId?: string) {
  const listings = await ctx.repo(MlListing).find({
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
      remoteQuantity: l.mlQuantity,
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
  input: z.output<typeof mlLinkSchema>,
) {
  const c = await requireConnection(ctx);
  const listing = await ctx.repo(MlListing).getById(id, {}, 'Anúncio não encontrado.');
  await ctx.repo(Product).getById(input.productId, {}, 'Produto não encontrado.');
  // Taken before reading the quantity: a sale in between may be discounted twice (a unit less
  // on sale), never lost (a unit sold twice).
  const linkedAt = new Date();
  const item = await readable(() => new MlClient(c.id).item(listing.itemId));
  if (isFullItem(item))
    throw unprocessable(
      'Este anúncio está no Full: o estoque fica no Mercado Livre e não pode ser sincronizado.',
    );
  const quantity = remoteQuantity(item, listing.variationId);
  if (quantity === null || item.status === 'closed')
    throw unprocessable('Este anúncio foi encerrado no Mercado Livre. Atualize a lista.');

  await ctx.transaction(async (tx) => {
    // Before the listing: whoever changes the stock locks the product first.
    if (input.source === 'mercado_livre')
      await setStock(tx, input.productId, quantity, {
        type: 'ml_import',
        notes: listing.itemId,
      });
    await tx.manager.getRepository(MlListing).update(listing.id, {
      productId: input.productId,
      linkedAt,
      mlQuantity: quantity,
      status: item.status,
      pushPending: true,
      attempts: 0,
      nextAttemptAt: null,
      lastError: null,
    });
    await audit(tx, 'ml_listing', id, 'update', { ...input, quantity });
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
    const quantities = new Set(group.map((l) => l.mlQuantity));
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
        source: !counted && i === 0 ? 'mercado_livre' : 'filametris',
      });
      linked++;
    }
  }
  return { linked, skipped };
}

export async function unlinkListing(ctx: RequestContext, id: string) {
  const listing = await ctx.repo(MlListing).getById(id, {}, 'Anúncio não encontrado.');
  await dataSource.getRepository(MlListing).update(listing.id, {
    productId: null,
    linkedAt: null,
    pushPending: false,
    attempts: 0,
    nextAttemptAt: null,
    lastError: null,
  });
  await audit(ctx, 'ml_listing', id, 'update', { unlinked: true });
}

/** "Sincronizar agora": checks every linked listing and waits for the result. */
export async function syncNow(ctx: RequestContext) {
  const c = await requireConnection(ctx);
  if (!c.syncEnabled) throw conflict('A sincronização está pausada. Ative-a antes.');
  await markAllPending(ctx.organizationId);
  await syncOrganization(ctx.organizationId);
  return getStatus(ctx);
}
