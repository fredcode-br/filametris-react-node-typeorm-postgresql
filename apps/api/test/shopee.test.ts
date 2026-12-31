import { createHmac } from 'node:crypto';
import { type Server, createServer } from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { env } from '../src/config/env.js';
import { dataSource } from '../src/database/data-source.js';
import { onStockChanged } from '../src/modules/stock/stock-events.js';
import { syncOrganization } from '../src/modules/shopee/shopee-sync.service.js';
import { type TestUser, app, productRefs, registerUser } from './helpers.js';

/** Minimal Shopee: signed calls, tokens, listings with variations, orders and promotions. */
interface FakeModel {
  model_id: number;
  model_sku: string;
  tier_index: number[];
  stock: number;
}
interface FakeItem {
  item_id: number;
  shop: number;
  item_name: string;
  item_sku: string;
  item_status: string;
  stock: number;
  reserved: number;
  fbs: boolean;
  locations: string[];
  models: FakeModel[];
}
interface FakeOrder {
  order_sn: string;
  shop: number;
  order_status: string;
  create_time: number;
  update_time: number;
  fulfillment_flag: string;
  pickup_done_time: number | null;
  item_list: {
    item_id: number;
    model_id: number;
    model_quantity_purchased: number;
    cancelled_qty: number;
  }[];
}
const shopee = {
  items: new Map<number, FakeItem>(),
  orders: [] as FakeOrder[],
  refresh: new Map<string, { shop: number; partner: string }>(),
  access: new Map<string, { shop: number; partner: string }>(),
  updates: [] as { item_id: number }[],
  detailQueries: [] as string[],
  refreshCalls: 0,
  failUpdate: '',
  needsLocation: false,
  brokenModels: new Set<number>(),
  /** Shops of the main account, when the authorization comes from one. */
  mainAccount: [] as number[],
  seq: 0,
};

function issue(shop: number, partner: string) {
  const n = ++shopee.seq;
  shopee.access.set(`at-${n}`, { shop, partner });
  shopee.refresh.set(`rt-${n}`, { shop, partner });
  return { access_token: `at-${n}`, refresh_token: `rt-${n}`, expire_in: 14400 };
}

const stockInfo = (item: FakeItem, stock: number) => ({
  summary_info: { total_reserved_stock: item.reserved, total_available_stock: stock },
  seller_stock: item.locations.map((location_id, i) => ({
    location_id,
    stock: i === 0 ? stock : 0,
  })),
});

let server: Server;
beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const send = (body: object, status = 200) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ request_id: 'r', error: '', message: '', ...body }));
      };
      const ok = (response: object) => send({ response });
      const url = new URL(req.url!, 'http://x');
      const q = url.searchParams;
      const token = q.get('access_token') ?? '';
      const partner = q.get('partner_id')!;
      const base = `${partner}${url.pathname}${q.get('timestamp')}${token}${q.get('shop_id') ?? ''}`;
      const sign = createHmac('sha256', 'test-shopee-key').update(base).digest('hex');
      if (q.get('sign') !== sign) return send({ error: 'error_sign', message: 'Wrong sign.' }, 403);
      const body = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>;
      const path = url.pathname.replace('/api/v2', '');

      if (path === '/auth/token/get') {
        if (body.main_account_id)
          return send({
            ...issue(shopee.mainAccount[0]!, partner),
            shop_id_list: shopee.mainAccount,
          });
        return send(issue(body.shop_id as number, partner));
      }
      if (path === '/auth/access_token/get') {
        shopee.refreshCalls++;
        const owner = shopee.refresh.get(body.refresh_token as string);
        shopee.refresh.delete(body.refresh_token as string);
        return owner?.shop === body.shop_id && owner?.partner === partner
          ? send(issue(owner!.shop, partner))
          : send({ error: 'error_param', message: 'Invalid refresh_token.' }, 403);
      }
      const owner = shopee.access.get(token);
      if (!owner || owner.partner !== partner || String(owner.shop) !== q.get('shop_id'))
        return send({ error: 'invalid_acceess_token', message: 'Invalid access_token.' }, 403);
      const { shop } = owner;
      if (path === '/shop/get_shop_info')
        return send({ shop_name: `LOJA${shop}`, expire_time: 1900000000 });
      if (path === '/product/get_item_list') {
        const all = [...shopee.items.values()].filter(
          (i) => i.shop === shop && q.getAll('item_status').includes(i.item_status),
        );
        // Small pages, so that every test goes through the pagination.
        const offset = Number(q.get('offset'));
        return ok({
          item: all.slice(offset, offset + 2).map(({ item_id }) => ({ item_id })),
          has_next_page: all.length > offset + 2,
          next_offset: offset + 2,
        });
      }
      if (path === '/product/get_item_base_info')
        return ok({
          item_list: q
            .get('item_id_list')!
            .split(',')
            .map((id) => shopee.items.get(Number(id)))
            .filter((i) => i !== undefined)
            .map((i) => ({
              item_id: i.item_id,
              item_name: i.item_name,
              item_sku: i.item_sku,
              item_status: i.item_status,
              has_model: i.models.length > 0,
              is_fulfillment_by_shopee: i.fbs,
              ...(i.models.length ? {} : { stock_info_v2: stockInfo(i, i.stock) }),
            })),
        });
      if (path === '/product/get_model_list') {
        const item = shopee.items.get(Number(q.get('item_id')))!;
        if (shopee.brokenModels.has(item.item_id))
          return send({ error: 'error_server', message: 'falhou' });
        return ok({
          tier_variation: [{ name: 'Cor', option_list: [{ option: 'Azul' }, { option: 'Preto' }] }],
          model: item.models.map(({ stock, ...m }) => ({
            ...m,
            stock_info_v2: stockInfo(item, stock),
          })),
        });
      }
      if (path === '/product/update_stock') {
        if (shopee.failUpdate) return send({ error: 'error_busi', message: shopee.failUpdate });
        const input = body as unknown as {
          item_id: number;
          stock_list: {
            model_id: number;
            seller_stock: { location_id?: string; stock: number }[];
          }[];
        };
        const item = shopee.items.get(input.item_id)!;
        const [entry] = input.stock_list;
        const { stock, location_id } = entry!.seller_stock[0]!;
        if (shopee.needsLocation && !location_id)
          return ok({ failure_list: [{ failed_reason: 'location id is required' }] });
        if (stock < item.reserved) return ok({ failure_list: [{ failed_reason: 'reserved' }] });
        const target = item.models.find((m) => m.model_id === entry!.model_id) ?? item;
        target.stock = stock;
        shopee.updates.push({ item_id: input.item_id });
        return ok({ success_list: [{ stock }] });
      }
      if (path === '/order/get_order_list') {
        const [from, to] = [Number(q.get('time_from')), Number(q.get('time_to'))];
        if (to - from > 15 * 86400) return send({ error: 'error_param', message: 'range' });
        const all = shopee.orders.filter(
          (o) => o.shop === shop && o.update_time >= from && o.update_time <= to,
        );
        const at = Number(q.get('cursor') || 0);
        return ok({
          order_list: all.slice(at, at + 1).map(({ order_sn }) => ({ order_sn })),
          more: all.length > at + 1,
          next_cursor: all.length > at + 1 ? String(at + 1) : '',
        });
      }
      if (path === '/order/get_order_detail') {
        shopee.detailQueries.push(q.get('response_optional_fields')!);
        const ids = q.get('order_sn_list')!.split(',');
        return ok({ order_list: shopee.orders.filter((o) => ids.includes(o.order_sn)) });
      }
      send({ error: 'error_not_found', message: path }, 404);
    });
  });
  await new Promise<void>((r) => server.listen(4798, '127.0.0.1', r));
});
afterAll(() => new Promise((r) => server.close(r)));
beforeEach(() => {
  shopee.items.clear();
  shopee.orders = [];
  shopee.updates = [];
  shopee.failUpdate = '';
  shopee.needsLocation = false;
  shopee.brokenModels.clear();
  env.SHOPEE_PARTNER_ID = '2001';
  env.SHOPEE_PARTNER_KEY = 'test-shopee-key';
});

let shops = 1000;
let itemSeq = 0;
let orderSeq = 0;
const base = '/integrations/shopee';
const now = () => Math.floor(Date.now() / 1000);

async function connect(u: TestUser, account: string | number = ++shops) {
  const start = await u.api.post(`${base}/connect`).expect(200);
  const url = new URL(start.body.url);
  const cookie = (start.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
  const who = typeof account === 'number' ? `shop_id=${account}` : account;
  const res = await request(app)
    .get(`/api/v1${base}/callback?code=c&${who}&state=${url.searchParams.get('state')}`)
    .set('Cookie', cookie)
    .expect(302);
  return { shop: Number(account), url, location: res.headers.location as string };
}

function addItem(shop: number, over: Partial<FakeItem> = {}) {
  const item: FakeItem = {
    item_id: ++itemSeq,
    shop,
    item_name: 'Vaso',
    item_sku: '',
    item_status: 'NORMAL',
    stock: 5,
    reserved: 0,
    fbs: false,
    locations: ['BRZ'],
    models: [],
    ...over,
  };
  shopee.items.set(item.item_id, item);
  return item;
}

function sell(item: FakeItem, quantity = 1, over: Partial<FakeOrder> = {}) {
  const model = item.models[0];
  (model ?? item).stock -= quantity;
  const order: FakeOrder = {
    order_sn: `2612${++orderSeq}ABC`,
    shop: item.shop,
    order_status: 'READY_TO_SHIP',
    create_time: now(),
    update_time: now(),
    fulfillment_flag: 'fulfilled_by_local_seller',
    pickup_done_time: null,
    item_list: [
      {
        item_id: item.item_id,
        model_id: model?.model_id ?? 0,
        model_quantity_purchased: quantity,
        cancelled_qty: 0,
      },
    ],
    ...over,
  };
  shopee.orders.push(order);
  return order;
}

async function product(u: TestUser, over: object = {}) {
  const refs = await productRefs(u);
  return (await u.api.post('/products', { name: 'Vaso', ...refs, ...over }).expect(201)).body;
}
const stockOf = async (u: TestUser, id: string) =>
  (await u.api.get(`/products/${id}`).expect(200)).body.stockQuantity as number;
const move = (u: TestUser, id: string, quantity: number, mode = 'in') =>
  u.api.post(`/products/${id}/stock-movements`, { mode, quantity }).expect(201);
interface Listing {
  id: string;
  itemId: string;
  variationId: string;
  variationName: string | null;
  sku: string | null;
  status: string;
  remoteQuantity: number;
  permalink: string;
  productId: string | null;
  lastError: string | null;
}
const listings = async (u: TestUser) =>
  (await u.api.post(`${base}/listings/refresh`).expect(200)).body.data as Listing[];
const savedListings = async (u: TestUser) =>
  (await u.api.get(`${base}/listings`).expect(200)).body.data as Listing[];

async function linked(over: Partial<FakeItem> = {}) {
  const u = await registerUser('Loja');
  const { shop } = await connect(u);
  const p = await product(u);
  const item = addItem(shop, { item_sku: p.sku, ...over });
  const [l] = await listings(u);
  await u.api
    .put(`${base}/listings/${l!.id}/product`, { productId: p.id, source: 'shopee' })
    .expect(204);
  await syncOrganization(u.organizationId);
  return { u, p, item, shop, listingId: l!.id };
}

describe('Shopee connection', () => {
  it('connects through the Brazilian page, hides the tokens and stores them encrypted', async () => {
    const u = await registerUser('Conexao');
    const { location, url } = await connect(u);
    expect(url.origin + url.pathname).toBe('https://open.shopee.com.br/auth');
    expect(url.searchParams.get('auth_type')).toBe('seller');
    expect(location).toContain('shopee=conectado');
    const status = (await u.api.get(base).expect(200)).body;
    expect(status.connection).toMatchObject({
      status: 'active',
      syncEnabled: true,
      authorizationExpiresAt: new Date(1900000000_000).toISOString(),
    });
    expect(JSON.stringify(status)).not.toMatch(/at-\d|rt-\d|token|test-shopee-key/i);
    const [row] = await dataSource.query(
      'SELECT access_token_enc FROM shopee_connections WHERE organization_id = $1',
      [u.organizationId],
    );
    expect(row.access_token_enc).not.toContain('at-');
  });

  it('refuses a callback from another browser, with a wrong state or without permission', async () => {
    const u = await registerUser('Csrf');
    const start = await u.api.post(`${base}/connect`).expect(200);
    const state = new URL(start.body.url).searchParams.get('state');
    const cookie = (start.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    const go = async (query: string, withCookie = true) => {
      const r = request(app).get(`/api/v1${base}/callback?${query}`);
      return (await (withCookie ? r.set('Cookie', cookie) : r)).headers.location;
    };
    expect(await go(`code=c&shop_id=7&state=${state}`, false)).toContain('shopee=expired');
    expect(await go('code=c&shop_id=7&state=x')).toContain('shopee=expired');
    expect(await go(`state=${state}`)).toContain('shopee=denied');
    expect((await u.api.get(base)).body.connection).toBeNull();
  });

  it('accepts a main account only when it authorizes one shop', async () => {
    const u = await registerUser('Principal');
    shopee.mainAccount = [++shops, ++shops];
    expect((await connect(u, 'main_account_id=9')).location).toContain('shopee=many_shops');
    shopee.mainAccount = [++shops];
    expect((await connect(u, 'main_account_id=9')).location).toContain('shopee=conectado');
    expect((await u.api.get(base)).body.connection.shopId).toBe(String(shops));
  });

  it('does not share a shop between organizations', async () => {
    const a = await registerUser('LojaA');
    const b = await registerUser('LojaB');
    const { shop } = await connect(a);
    expect((await connect(b, shop)).location).toContain('shopee=in_use');
    await b.api.post(`${base}/listings/refresh`).expect(409);
  });

  it('renews the token once for parallel calls and asks to reconnect when revoked', async () => {
    const { u } = await linked();
    const expire = () =>
      dataSource.query(
        `UPDATE shopee_connections SET token_expires_at = now() WHERE organization_id = $1`,
        [u.organizationId],
      );
    await expire();
    shopee.refreshCalls = 0;
    await Promise.all([listings(u), listings(u), listings(u)]);
    expect(shopee.refreshCalls).toBe(1);
    // Refused before the expected time: renewed and repeated.
    shopee.access.clear();
    await listings(u);
    expect(shopee.refreshCalls).toBe(2);
    shopee.refresh.clear();
    await expire();
    await syncOrganization(u.organizationId);
    expect((await u.api.get(base)).body.connection.status).toBe('reauth_required');
  });

  it('keeps the links when the Shopee application is replaced and the same shop reconnects', async () => {
    const { u, p, item, shop } = await linked();
    env.SHOPEE_PARTNER_ID = '3002';
    await syncOrganization(u.organizationId);
    expect((await u.api.get(base)).body.connection.status).toBe('reauth_required');
    sell(item, 2);
    expect((await connect(u, shop)).location).toContain('shopee=conectado');
    expect((await savedListings(u))[0]!.productId).toBe(p.id);
    // Sales made while the shop was disconnected are not lost.
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(3);
    // Another shop starts from zero.
    await connect(u);
    expect(await savedListings(u)).toHaveLength(0);
  });

  it('explains a refused application key without dropping the authorization', async () => {
    const { u } = await linked();
    env.SHOPEE_PARTNER_KEY = 'vencida';
    await syncOrganization(u.organizationId);
    const { connection } = (await u.api.get(base)).body;
    expect(connection.status).toBe('active');
    expect(connection.lastError).toContain('SHOPEE_PARTNER_KEY');
    env.SHOPEE_PARTNER_KEY = 'test-shopee-key';
    await syncOrganization(u.organizationId);
    expect((await u.api.get(base)).body.connection.lastError).toBeNull();
  });
});

describe('Shopee listings', () => {
  it('reads every page and one row per variation', async () => {
    const u = await registerUser('Lista');
    const { shop } = await connect(u);
    for (let i = 0; i < 4; i++) addItem(shop);
    const item = addItem(shop, {
      item_sku: 'PAI',
      item_status: 'UNLIST',
      models: [
        { model_id: 11, model_sku: 'A', tier_index: [0], stock: 2 },
        { model_id: 12, model_sku: '', tier_index: [1], stock: 7 },
      ],
    });
    addItem(shop, { item_status: 'SELLER_DELETE' });
    const all = await listings(u);
    expect(all).toHaveLength(6);
    const rows = all.filter((l) => l.itemId === String(item.item_id));
    expect(rows).toMatchObject([
      { variationId: '11', variationName: 'Cor: Azul', sku: 'A', remoteQuantity: 2 },
      { variationId: '12', variationName: 'Cor: Preto', sku: 'PAI', remoteQuantity: 7 },
    ]);
    expect(rows[0]!.status).toBe('unlisted');
    expect(rows[0]!.permalink).toBe(`https://shopee.com.br/product/${shop}/${item.item_id}`);
  });

  it('closes a deleted listing but keeps one that could not be read', async () => {
    const { u, item, shop } = await linked({
      models: [{ model_id: 21, model_sku: 'A', tier_index: [0], stock: 5 }],
    });
    addItem(shop);
    const status = async () =>
      (await listings(u)).find((l) => l.itemId === String(item.item_id))!.status;
    shopee.brokenModels.add(item.item_id);
    expect(await status()).toBe('active');
    shopee.brokenModels.clear();
    shopee.items.delete(item.item_id);
    expect(await status()).toBe('closed');
  });

  it("refuses listings in Shopee's warehouse or with stock in many places", async () => {
    const { u, p, shop } = await linked();
    const fbs = addItem(shop, { fbs: true });
    const many = addItem(shop, { locations: ['BR1', 'BR2'] });
    const all = await listings(u);
    for (const item of [fbs, many])
      await u.api
        .put(`${base}/listings/${all.find((l) => l.itemId === String(item.item_id))!.id}/product`, {
          productId: p.id,
          source: 'filametris',
        })
        .expect(422);
  });

  it('links by SKU only when the quantity is not in doubt', async () => {
    const u = await registerUser('Sku');
    const { shop } = await connect(u);
    const never = await product(u);
    const different = await product(u, { stockQuantity: 9 });
    addItem(shop, { item_sku: never.sku.toLowerCase(), stock: 7 });
    const doubt = addItem(shop, { item_sku: different.sku, stock: 2 });
    await listings(u);
    const r = await u.api.post(`${base}/listings/link-by-sku`).expect(200);
    expect(r.body).toEqual({ linked: 1, skipped: 1 });
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, never.id)).toBe(7);
    expect(doubt.stock).toBe(2);
    expect(shopee.updates).toHaveLength(0);
  });
});

describe('Shopee stock', () => {
  it('sends stock changes and discounts sales once, without asking for buyer data', async () => {
    const { u, p, item } = await linked();
    expect(await stockOf(u, p.id)).toBe(5);
    expect(shopee.updates).toHaveLength(0);
    await move(u, p.id, 3);
    await syncOrganization(u.organizationId);
    expect(item.stock).toBe(8);
    sell(item, 2);
    sell(item, 1, { order_status: 'UNPAID' });
    await syncOrganization(u.organizationId);
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(5);
    expect(item.stock).toBe(5);
    expect(shopee.detailQueries.join()).not.toMatch(/buyer|recipient|cpf/);
    const { data } = (await u.api.get(`/products/${p.id}/stock-movements`).expect(200)).body;
    expect(data.filter((m: { type: string }) => m.type === 'shopee_sale')).toHaveLength(2);
    expect(data[0].shopeeOrderSn).toMatch(/ABC$/);
  });

  it('changes only the linked variation', async () => {
    const { u, p, item } = await linked({
      models: [
        { model_id: 31, model_sku: 'A', tier_index: [0], stock: 2 },
        { model_id: 32, model_sku: 'B', tier_index: [1], stock: 7 },
      ],
    });
    await move(u, p.id, 1);
    await syncOrganization(u.organizationId);
    expect(item.models.reduce((s, m) => s + m.stock, 0)).toBe(10);
  });

  it('waits for the order when units are missing at Shopee', async () => {
    const { u, p, item } = await linked();
    const order = sell(item);
    shopee.orders = [];
    await move(u, p.id, 1);
    await syncOrganization(u.organizationId);
    expect(item.stock).toBe(4);
    shopee.orders = [order];
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(5);
    expect(item.stock).toBe(5);
  });

  it('returns cancelled units, whole or in part, unless already shipped', async () => {
    const { u, p, item } = await linked();
    const whole = sell(item);
    const part = sell(item, 2);
    const shipped = sell(item);
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(1);
    whole.order_status = 'CANCELLED';
    part.item_list[0]!.cancelled_qty = 1;
    shipped.order_status = 'CANCELLED';
    shipped.pickup_done_time = now();
    await syncOrganization(u.organizationId);
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(3);
    expect(item.stock).toBe(3);
    part.order_status = 'CANCELLED';
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(4);
  });

  it("ignores sales from before the link and from Shopee's warehouse", async () => {
    const { u, p, item } = await linked();
    sell(item, 1, { create_time: now() - 3600 });
    sell(item, 1, { fulfillment_flag: 'fulfilled_by_shopee' });
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(5);
  });

  it('reads the sales of a long pause in periods accepted by Shopee', async () => {
    const { u, p, item } = await linked();
    const day = 86_400;
    await dataSource.query(
      `UPDATE shopee_connections SET orders_cursor = now() - interval '40 days' WHERE organization_id = $1`,
      [u.organizationId],
    );
    await dataSource.query(
      `UPDATE shopee_listings SET linked_at = now() - interval '50 days' WHERE organization_id = $1`,
      [u.organizationId],
    );
    for (const ago of [35, 20, 1])
      sell(item, 1, { create_time: now() - ago * day, update_time: now() - ago * day });
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(2);
  });

  it('names the warehouse when Shopee requires it', async () => {
    const { u, p, item } = await linked();
    shopee.needsLocation = true;
    await move(u, p.id, 1);
    await syncOrganization(u.organizationId);
    expect(item.stock).toBe(6);
  });

  it('explains stock reserved for a promotion and records other failures', async () => {
    const { u, p, item } = await linked();
    item.reserved = 4;
    await move(u, p.id, 3, 'out');
    await syncOrganization(u.organizationId);
    expect((await savedListings(u))[0]!.lastError).toContain('promoção');
    expect(item.stock).toBe(5);
    item.reserved = 0;
    shopee.failUpdate = 'falhou';
    await u.api.post(`${base}/sync`).expect(200);
    expect((await savedListings(u))[0]!.lastError).toContain('falhou');
    shopee.failUpdate = '';
    await u.api.post(`${base}/sync`).expect(200);
    expect(item.stock).toBe(2);
    expect((await savedListings(u))[0]!.lastError).toBeNull();
  });

  it('answers notifications at once, whatever they contain', async () => {
    const send = (body: object) =>
      request(app).post(`/api/v1${base}/notifications`).send(body).expect(200);
    await send({ code: 3, shop_id: 1, data: { ordersn: 'X', status: 'READY_TO_SHIP' } });
    await send({ code: 3, shop_id: "1' OR 1=1" });
    await send({});
  });
});

describe('Product for sale in both channels', () => {
  it('sends a Shopee sale to the Mercado Livre listing and the other way around', async () => {
    const { u, p, item } = await linked();
    await dataSource.query(
      `INSERT INTO ml_listings (organization_id, item_id, title, status, ml_quantity, product_id, linked_at)
       VALUES ($1, 'MLB1', 'Vaso', 'active', 5, $2, now())`,
      [u.organizationId, p.id],
    );
    const notified: string[] = [];
    onStockChanged((org) => notified.push(org));
    sell(item, 2);
    await syncOrganization(u.organizationId);
    const [ml] = await dataSource.query(
      'SELECT push_pending FROM ml_listings WHERE product_id = $1',
      [p.id],
    );
    expect(ml.push_pending).toBe(true);
    // The Mercado Livre worker hears about it at once, instead of in its next round.
    expect(notified).toEqual([u.organizationId]);
    await syncOrganization(u.organizationId);
    expect(notified).toHaveLength(1);
    // Any other change of the product, such as a Mercado Livre sale, reaches Shopee.
    await move(u, p.id, 1, 'out');
    await syncOrganization(u.organizationId);
    expect(item.stock).toBe(2);
  });
});
