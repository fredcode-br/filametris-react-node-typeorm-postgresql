import { idParamsSchema, shopeeLinkSchema, shopeeSettingsSchema } from '@filametris/shared';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { route } from '../../lib/http.js';
import { logger } from '../../lib/logger.js';
import { notifyStockChanged } from '../stock/stock-events.js';
import * as service from './shopee.service.js';
import { requestSync } from './shopee-worker.js';

export const shopeeRouter = Router();
const tag = 'Shopee';
const base = '/integrations/shopee';
/** "order_status_push". */
const ORDER_STATUS_PUSH = 3;
const admins = ['owner', 'admin'];
const cookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'lax' as const,
  path: `/api/v1${base}`,
};

route(shopeeRouter, {
  method: 'get',
  path: base,
  tag,
  summary: 'Situação da integração',
  handler: ({ ctx }) => service.getStatus(ctx),
});
route(shopeeRouter, {
  method: 'post',
  path: `${base}/connect`,
  tag,
  summary: 'Iniciar a autorização (devolve o endereço da Shopee)',
  roles: admins,
  handler: ({ ctx, res }) => {
    const { url, cookie } = service.startAuthorization(ctx);
    res.cookie(service.OAUTH_COOKIE, cookie, {
      ...cookieOptions,
      maxAge: service.OAUTH_TTL_SECONDS * 1000,
    });
    return { url };
  },
});
route(shopeeRouter, {
  method: 'get',
  path: `${base}/callback`,
  tag,
  summary: 'Retorno da autorização da Shopee',
  auth: false,
  raw: true,
  query: z.object({
    code: z.string().optional(),
    state: z.string().optional(),
    shop_id: z
      .string()
      .regex(/^\d{1,20}$/)
      .optional(),
    main_account_id: z
      .string()
      .regex(/^\d{1,20}$/)
      .optional(),
  }),
  handler: async ({ req, res, query }) => {
    const cookies = req.cookies as Record<string, string | undefined>;
    const result = await service.finishAuthorization(
      cookies[service.OAUTH_COOKIE],
      query,
      req.ip ?? null,
    );
    res.clearCookie(service.OAUTH_COOKIE, cookieOptions);
    const outcome = result.ok ? 'conectado' : result.reason;
    res.redirect(
      `${env.WEB_URL.replace(/\/$/, '')}/configuracoes?aba=integracoes&shopee=${outcome}`,
    );
  },
});
route(shopeeRouter, {
  method: 'post',
  path: `${base}/notifications`,
  tag,
  summary: 'Avisos da Shopee (pedidos)',
  description: 'Os avisos servem só para antecipar a leitura dos pedidos na API da Shopee.',
  auth: false,
  raw: true,
  handler: ({ req, res }) => {
    // Shopee expects a quick, empty answer, so the work happens afterwards.
    res.status(200).end();
    const body = req.body as { code?: unknown; shop_id?: unknown } | undefined;
    if (body?.code !== ORDER_STATUS_PUSH || !/^\d{1,20}$/.test(String(body.shop_id))) return;
    service
      .findOrganizationByShop(String(body.shop_id))
      .then((org) => org && requestSync(org))
      .catch((err) => logger.error({ err }, 'Falha ao tratar aviso da Shopee'));
  },
});
route(shopeeRouter, {
  method: 'put',
  path: `${base}/settings`,
  tag,
  summary: 'Pausar ou retomar a sincronização',
  roles: admins,
  body: shopeeSettingsSchema,
  handler: ({ ctx, body }) => service.updateSettings(ctx, body),
});
route(shopeeRouter, {
  method: 'delete',
  path: base,
  tag,
  summary: 'Desconectar a loja',
  roles: admins,
  status: 204,
  handler: ({ ctx }) => service.disconnect(ctx),
});
route(shopeeRouter, {
  method: 'post',
  path: `${base}/sync`,
  tag,
  summary: 'Sincronizar agora',
  handler: ({ ctx }) => service.syncNow(ctx),
});
route(shopeeRouter, {
  method: 'get',
  path: `${base}/listings`,
  tag,
  summary: 'Anúncios da loja e produtos vinculados',
  query: z.object({ productId: z.uuid().optional() }),
  handler: async ({ ctx, query }) => ({ data: await service.listListings(ctx, query.productId) }),
});
route(shopeeRouter, {
  method: 'post',
  path: `${base}/listings/refresh`,
  tag,
  summary: 'Buscar os anúncios na Shopee',
  handler: async ({ ctx }) => ({ data: await service.refreshListings(ctx) }),
});
route(shopeeRouter, {
  method: 'post',
  path: `${base}/listings/link-by-sku`,
  tag,
  summary: 'Vincular anúncios aos produtos de mesmo SKU',
  handler: async ({ ctx }) => {
    const result = await service.linkBySku(ctx);
    notifyStockChanged(ctx.organizationId);
    return result;
  },
});
route(shopeeRouter, {
  method: 'put',
  path: `${base}/listings/:id/product`,
  tag,
  summary: 'Vincular o anúncio a um produto',
  params: idParamsSchema,
  status: 204,
  body: shopeeLinkSchema,
  handler: async ({ ctx, params, body }) => {
    await service.linkListing(ctx, params.id, body);
    notifyStockChanged(ctx.organizationId);
  },
});
route(shopeeRouter, {
  method: 'delete',
  path: `${base}/listings/:id/product`,
  tag,
  summary: 'Desvincular o anúncio',
  params: idParamsSchema,
  status: 204,
  handler: ({ ctx, params }) => service.unlinkListing(ctx, params.id),
});
