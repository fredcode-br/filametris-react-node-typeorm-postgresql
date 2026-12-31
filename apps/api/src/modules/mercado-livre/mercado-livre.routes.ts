import { idParamsSchema, mlLinkSchema, mlSettingsSchema } from '@filametris/shared';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { route } from '../../lib/http.js';
import { logger } from '../../lib/logger.js';
import { notifyStockChanged } from '../stock/stock-events.js';
import * as service from './mercado-livre.service.js';
import { requestSync } from './ml-worker.js';

export const mercadoLivreRouter = Router();
const tag = 'Mercado Livre';
const base = '/integrations/mercado-livre';
const admins = ['owner', 'admin'];
const cookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'lax' as const,
  path: `/api/v1${base}`,
};

route(mercadoLivreRouter, {
  method: 'get',
  path: base,
  tag,
  summary: 'Situação da integração',
  handler: ({ ctx }) => service.getStatus(ctx),
});
route(mercadoLivreRouter, {
  method: 'post',
  path: `${base}/connect`,
  tag,
  summary: 'Iniciar a autorização (devolve o endereço do Mercado Livre)',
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
route(mercadoLivreRouter, {
  method: 'get',
  path: `${base}/callback`,
  tag,
  summary: 'Retorno da autorização do Mercado Livre',
  auth: false,
  raw: true,
  query: z.object({ code: z.string().optional(), state: z.string().optional() }),
  handler: async ({ req, res, query }) => {
    const cookies = req.cookies as Record<string, string | undefined>;
    const result = await service.finishAuthorization(
      cookies[service.OAUTH_COOKIE],
      query,
      req.ip ?? null,
    );
    res.clearCookie(service.OAUTH_COOKIE, cookieOptions);
    const outcome = result.ok ? 'conectado' : result.reason;
    res.redirect(`${env.WEB_URL.replace(/\/$/, '')}/configuracoes?aba=integracoes&ml=${outcome}`);
  },
});
route(mercadoLivreRouter, {
  method: 'post',
  path: `${base}/notifications`,
  tag,
  summary: 'Avisos do Mercado Livre (pedidos)',
  description:
    'Os avisos não são assinados: servem só para antecipar a leitura dos pedidos na API do Mercado Livre.',
  auth: false,
  raw: true,
  handler: ({ req, res }) => {
    // Mercado Livre expects the answer within 500 ms, so the work happens afterwards.
    res.status(200).end();
    const body = req.body as { topic?: unknown; user_id?: unknown } | undefined;
    if (body?.topic !== 'orders_v2' || !/^\d{1,20}$/.test(String(body.user_id))) return;
    service
      .findOrganizationByMlUser(String(body.user_id))
      .then((org) => org && requestSync(org))
      .catch((err) => logger.error({ err }, 'Falha ao tratar aviso do Mercado Livre'));
  },
});
route(mercadoLivreRouter, {
  method: 'put',
  path: `${base}/settings`,
  tag,
  summary: 'Pausar ou retomar a sincronização',
  roles: admins,
  body: mlSettingsSchema,
  handler: ({ ctx, body }) => service.updateSettings(ctx, body),
});
route(mercadoLivreRouter, {
  method: 'delete',
  path: base,
  tag,
  summary: 'Desconectar a conta',
  roles: admins,
  status: 204,
  handler: ({ ctx }) => service.disconnect(ctx),
});
route(mercadoLivreRouter, {
  method: 'post',
  path: `${base}/sync`,
  tag,
  summary: 'Sincronizar agora',
  handler: ({ ctx }) => service.syncNow(ctx),
});
route(mercadoLivreRouter, {
  method: 'get',
  path: `${base}/listings`,
  tag,
  summary: 'Anúncios da conta e produtos vinculados',
  query: z.object({ productId: z.uuid().optional() }),
  handler: async ({ ctx, query }) => ({ data: await service.listListings(ctx, query.productId) }),
});
route(mercadoLivreRouter, {
  method: 'post',
  path: `${base}/listings/refresh`,
  tag,
  summary: 'Buscar os anúncios no Mercado Livre',
  handler: async ({ ctx }) => ({ data: await service.refreshListings(ctx) }),
});
route(mercadoLivreRouter, {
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
route(mercadoLivreRouter, {
  method: 'put',
  path: `${base}/listings/:id/product`,
  tag,
  summary: 'Vincular o anúncio a um produto',
  params: idParamsSchema,
  status: 204,
  body: mlLinkSchema,
  handler: async ({ ctx, params, body }) => {
    await service.linkListing(ctx, params.id, body);
    notifyStockChanged(ctx.organizationId);
  },
});
route(mercadoLivreRouter, {
  method: 'delete',
  path: `${base}/listings/:id/product`,
  tag,
  summary: 'Desvincular o anúncio',
  params: idParamsSchema,
  status: 204,
  handler: ({ ctx, params }) => service.unlinkListing(ctx, params.id),
});
