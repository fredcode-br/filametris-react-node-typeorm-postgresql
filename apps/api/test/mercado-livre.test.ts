import { type Server, createServer } from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { dataSource } from '../src/database/data-source.js';
import { syncOrganization } from '../src/modules/mercado-livre/ml-sync.service.js';
import { type TestUser, app, productRefs, registerUser } from './helpers.js';

/** Minimal Mercado Livre: accounts, single-use refresh tokens, items, orders and shipments. */
interface FakeItem {
  id: string;
  title: string;
  status: string;
  available_quantity: number;
  seller: number;
  attributes: { id: string; value_name: string }[];
  shipping: { logistic_type: string };
  variations: {
    id: number;
    available_quantity: number;
    attributes: { id: string; value_name: string }[];
    attribute_combinations: { id: string; name: string; value_name: string }[];
  }[];
}
interface FakeOrder {
  id: number;
  seller: number;
  status: string;
  date_created: string;
  shipping: { id: number };
  order_items: { quantity: number; item: { id: string; variation_id: number | null } }[];
}
const ml = {
  items: new Map<string, FakeItem>(),
  orders: [] as FakeOrder[],
  shipments: new Map<number, { status: string; logistic_type: string }>(),
  refresh: new Map<string, number>(),
  access: new Map<string, number>(),
  puts: [] as { id: string; body: Record<string, unknown> }[],
  refreshCalls: 0,
  failPut: 0,
  bulkStatus: new Map<string, number>(),
  seq: 0,
};

function issue(user: number) {
  const n = ++ml.seq;
  ml.access.set(`at-${n}`, user);
  ml.refresh.set(`rt-${n}`, user);
  return { access_token: `at-${n}`, refresh_token: `rt-${n}`, expires_in: 21600, user_id: user };
}

let server: Server;
beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const send = (status: number, body: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      const url = new URL(req.url!, 'http://x');
      if (url.pathname === '/oauth/token') {
        const form = new URLSearchParams(raw);
        if (form.get('grant_type') === 'authorization_code') {
          if (!form.get('code_verifier')) return send(400, { error: 'invalid_request' });
          return send(200, issue(Number(form.get('code'))));
        }
        ml.refreshCalls++;
        const token = form.get('refresh_token')!;
        const user = ml.refresh.get(token);
        ml.refresh.delete(token);
        return user ? send(200, issue(user)) : send(400, { error: 'invalid_grant' });
      }
      const user = ml.access.get((req.headers.authorization ?? '').replace('Bearer ', ''));
      if (!user) return send(401, { message: 'invalid access token' });
      if (url.pathname === '/users/me') return send(200, { id: user, nickname: `LOJA${user}` });
      if (url.pathname.endsWith('/items/search'))
        return send(200, {
          results: url.searchParams.has('scroll_id')
            ? []
            : [...ml.items.values()].filter((i) => i.seller === user).map((i) => i.id),
          scroll_id: 'abc',
        });
      // Retired by Mercado Livre: the real API answers without details.
      if (url.pathname === '/items') return send(410, {});
      if (url.pathname === '/items/bulk')
        return send(
          200,
          url.searchParams
            .get('ids')!
            .split(',')
            .map((id) => {
              const status = ml.bulkStatus.get(id) ?? (ml.items.has(id) ? 200 : 404);
              return status === 200
                ? { id, status_code: 200, body: ml.items.get(id) }
                : { id, status_code: status, error: 'error' };
            }),
        );
      if (url.pathname === '/orders/search') {
        const results = ml.orders.filter((o) => o.seller === user);
        return send(200, { results, paging: { total: results.length } });
      }
      if (url.pathname.startsWith('/shipments/')) {
        const s = ml.shipments.get(Number(url.pathname.split('/')[2]));
        return s ? send(200, s) : send(404, {});
      }
      const item = ml.items.get(url.pathname.split('/')[2]!);
      if (!item) return send(404, { message: 'not found' });
      if (req.method !== 'PUT') return send(200, item);
      if (ml.failPut) return send(ml.failPut, { message: 'falhou' });
      const body = JSON.parse(raw) as {
        available_quantity?: number;
        variations?: { id: number; available_quantity?: number }[];
      };
      ml.puts.push({ id: item.id, body });
      if (body.available_quantity !== undefined) item.available_quantity = body.available_quantity;
      if (body.variations)
        // Like the real API: variations left out are deleted.
        item.variations = item.variations
          .filter((v) => body.variations!.some((b) => b.id === v.id))
          .map((v) => ({ ...v, ...body.variations!.find((b) => b.id === v.id) }));
      return send(200, item);
    });
  });
  await new Promise<void>((r) => server.listen(4799, '127.0.0.1', r));
});
afterAll(() => new Promise((r) => server.close(r)));
beforeEach(() => {
  ml.items.clear();
  ml.orders = [];
  ml.shipments.clear();
  ml.puts = [];
  ml.failPut = 0;
  ml.bulkStatus.clear();
});

let sellers = 1000;
let itemSeq = 0;
const base = '/integrations/mercado-livre';

async function connect(u: TestUser, seller = ++sellers) {
  const start = await u.api.post(`${base}/connect`).expect(200);
  const url = new URL(start.body.url);
  const cookie = (start.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
  const res = await request(app)
    .get(`/api/v1${base}/callback?code=${seller}&state=${url.searchParams.get('state')}`)
    .set('Cookie', cookie)
    .expect(302);
  return { seller, location: res.headers.location as string };
}

function addItem(seller: number, over: Partial<FakeItem> & { sku?: string } = {}) {
  const { sku, ...rest } = over;
  const item: FakeItem = {
    id: `MLB${++itemSeq}`,
    title: 'Vaso',
    status: 'active',
    available_quantity: 5,
    seller,
    attributes: sku ? [{ id: 'SELLER_SKU', value_name: sku }] : [],
    shipping: { logistic_type: 'drop_off' },
    variations: [],
    ...rest,
  };
  ml.items.set(item.id, item);
  return item;
}

let orderSeq = 0;
function sell(item: FakeItem, quantity = 1, over: Partial<FakeOrder> = {}) {
  const variation = item.variations[0];
  if (variation) variation.available_quantity -= quantity;
  else item.available_quantity -= quantity;
  const id = ++orderSeq;
  ml.shipments.set(id, { status: 'ready_to_ship', logistic_type: item.shipping.logistic_type });
  const order: FakeOrder = {
    id,
    seller: item.seller,
    status: 'paid',
    date_created: new Date().toISOString(),
    shipping: { id },
    order_items: [{ quantity, item: { id: item.id, variation_id: variation?.id ?? null } }],
    ...over,
  };
  ml.orders.push(order);
  return order;
}

async function product(u: TestUser, over: object = {}) {
  const refs = await productRefs(u);
  return (await u.api.post('/products', { name: 'Vaso', ...refs, ...over }).expect(201)).body;
}
const stockOf = async (u: TestUser, id: string) =>
  (await u.api.get(`/products/${id}`).expect(200)).body.stockQuantity as number;
const listings = async (u: TestUser) =>
  (await u.api.post(`${base}/listings/refresh`).expect(200)).body.data as {
    id: string;
    itemId: string;
    variationId: string;
    status: string;
    mlQuantity: number;
    lastError: string | null;
    suggestedProduct: { id: string } | null;
  }[];

async function linked(over: { product?: object; item?: Partial<FakeItem> } = {}) {
  const u = await registerUser('Loja');
  const { seller } = await connect(u);
  const p = await product(u, over.product);
  const item = addItem(seller, { sku: p.sku, ...over.item });
  const [l] = await listings(u);
  await u.api
    .put(`${base}/listings/${l!.id}/product`, { productId: p.id, source: 'mercado_livre' })
    .expect(204);
  await syncOrganization(u.organizationId);
  return { u, p, item, seller, listingId: l!.id };
}

describe('Mercado Livre connection', () => {
  it('connects, never exposes tokens and stores them encrypted', async () => {
    const u = await registerUser('Conexao');
    const { location } = await connect(u);
    expect(location).toContain('ml=conectado');
    const status = (await u.api.get(base).expect(200)).body;
    expect(status.connection).toMatchObject({ status: 'active', syncEnabled: true });
    expect(JSON.stringify(status)).not.toMatch(/at-|rt-|token/i);
    const [row] = await dataSource.query(
      'SELECT access_token_enc FROM ml_connections WHERE organization_id = $1',
      [u.organizationId],
    );
    expect(row.access_token_enc).not.toContain('at-');
  });

  it('refuses a callback from another browser or with a wrong state', async () => {
    const u = await registerUser('Csrf');
    const start = await u.api.post(`${base}/connect`).expect(200);
    const state = new URL(start.body.url).searchParams.get('state');
    const cookie = (start.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    const noCookie = await request(app).get(`/api/v1${base}/callback?code=77&state=${state}`);
    expect(noCookie.headers.location).toContain('ml=expired');
    const wrong = await request(app)
      .get(`/api/v1${base}/callback?code=77&state=x`)
      .set('Cookie', cookie);
    expect(wrong.headers.location).toContain('ml=expired');
    expect((await u.api.get(base)).body.connection).toBeNull();
  });

  it('does not share an account between organizations', async () => {
    const a = await registerUser('ContaA');
    const b = await registerUser('ContaB');
    const { seller } = await connect(a);
    expect((await connect(b, seller)).location).toContain('ml=in_use');
    await b.api.post(`${base}/listings/refresh`).expect(409);
  });

  it('renews the token once for parallel calls and asks to reconnect when revoked', async () => {
    const { u } = await linked();
    const expire = () =>
      dataSource.query(
        `UPDATE ml_connections SET token_expires_at = now() WHERE organization_id = $1`,
        [u.organizationId],
      );
    await expire();
    ml.refreshCalls = 0;
    await Promise.all([listings(u), listings(u), listings(u)]);
    expect(ml.refreshCalls).toBe(1);
    ml.refresh.clear();
    await expire();
    await syncOrganization(u.organizationId);
    expect((await u.api.get(base)).body.connection.status).toBe('reauth_required');
  });
});

describe('Mercado Livre listings', () => {
  it('closes a deleted listing but keeps one that could not be read', async () => {
    const { u, item, seller } = await linked();
    addItem(seller);
    ml.bulkStatus.set(item.id, 403);
    expect((await listings(u)).find((x) => x.itemId === item.id)!.status).toBe('active');
    ml.bulkStatus.set(item.id, 404);
    expect((await listings(u)).find((x) => x.itemId === item.id)!.status).toBe('closed');
  });

  it('reports an error when no listing could be read', async () => {
    const { u, item } = await linked();
    ml.bulkStatus.set(item.id, 403);
    await u.api.post(`${base}/listings/refresh`).expect(502);
  });
});

describe('Mercado Livre stock', () => {
  it('takes the starting quantity from the listing without touching it', async () => {
    const { u, p, item } = await linked();
    expect(await stockOf(u, p.id)).toBe(5);
    expect(item.available_quantity).toBe(5);
    expect(ml.puts).toHaveLength(0);
  });

  it('sends stock changes and discounts sales once', async () => {
    const { u, p, item } = await linked();
    await u.api.post(`/products/${p.id}/stock-movements`, { mode: 'in', quantity: 3 }).expect(201);
    await syncOrganization(u.organizationId);
    expect(item.available_quantity).toBe(8);
    sell(item, 2);
    await syncOrganization(u.organizationId);
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(6);
    expect(item.available_quantity).toBe(6);
    // Print posted together with a sale: both count.
    sell(item, 1);
    await u.api.post(`/products/${p.id}/stock-movements`, { mode: 'in', quantity: 4 }).expect(201);
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(9);
    expect(item.available_quantity).toBe(9);
  });

  it('updates the other listings of the product after a sale', async () => {
    const { u, p, item, seller } = await linked();
    const other = addItem(seller, { sku: p.sku, available_quantity: 5 });
    const l = (await listings(u)).find((x) => x.itemId === other.id)!;
    await u.api
      .put(`${base}/listings/${l.id}/product`, { productId: p.id, source: 'filametris' })
      .expect(204);
    sell(item);
    await syncOrganization(u.organizationId);
    expect(other.available_quantity).toBe(4);
  });

  it('waits for the order when units are missing at Mercado Livre', async () => {
    const { u, p, item } = await linked();
    const order = sell(item);
    ml.orders = []; // sold, but the order is not in the search yet
    await u.api.post(`/products/${p.id}/stock-movements`, { mode: 'in', quantity: 1 }).expect(201);
    await syncOrganization(u.organizationId);
    expect(item.available_quantity).toBe(4); // not overwritten with 6
    ml.orders = [order];
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(5);
    expect(item.available_quantity).toBe(5);
  });

  it('returns cancelled sales to the stock, unless already shipped', async () => {
    const { u, p, item } = await linked();
    const a = sell(item);
    const b = sell(item);
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(3);
    a.status = 'cancelled';
    b.status = 'cancelled';
    ml.shipments.get(b.id)!.status = 'shipped';
    await syncOrganization(u.organizationId);
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(4);
    expect(item.available_quantity).toBe(4);
  });

  it('ignores sales from before the link and sales shipped by Full', async () => {
    const { u, p, item } = await linked();
    ml.orders = [];
    sell(item, 1, { date_created: '2026-01-01T00:00:00.000-04:00' });
    const full = sell(item, 1);
    ml.shipments.get(full.id)!.logistic_type = 'fulfillment';
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(5);
  });

  it('changes only the linked variation and keeps the others', async () => {
    const v = (id: number, qty: number, sku: string) => ({
      id,
      available_quantity: qty,
      attributes: [{ id: 'SELLER_SKU', value_name: sku }],
      attribute_combinations: [{ id: 'COLOR', name: 'Cor', value_name: 'Azul' }],
    });
    const { u, p, item } = await linked({ item: { variations: [v(11, 2, 'A'), v(12, 7, 'B')] } });
    await u.api.post(`/products/${p.id}/stock-movements`, { mode: 'in', quantity: 1 }).expect(201);
    await syncOrganization(u.organizationId);
    const after = item.variations.map((x) => [x.id, x.available_quantity]);
    expect(after).toHaveLength(2);
    expect(after.some(([, q]) => q === 3 || q === 8)).toBe(true);
    expect(item.variations.reduce((s, x) => s + x.available_quantity, 0)).toBe(10);
  });

  it('refuses Full listings and never sends a negative quantity', async () => {
    const { u, p, item, seller } = await linked({ item: { available_quantity: 1 } });
    const full = addItem(seller, { shipping: { logistic_type: 'fulfillment' } });
    const l = (await listings(u)).find((x) => x.itemId === full.id)!;
    await u.api
      .put(`${base}/listings/${l.id}/product`, { productId: p.id, source: 'filametris' })
      .expect(422);
    await u.api.post(`/products/${p.id}/stock-movements`, { mode: 'out', quantity: 1 }).expect(201);
    sell(item, 1);
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, p.id)).toBe(-1);
    expect(item.available_quantity).toBe(0);
  });

  it('records failures, retries later and respects the pause', async () => {
    const { u, p, item, listingId } = await linked();
    ml.failPut = 400;
    await u.api.post(`/products/${p.id}/stock-movements`, { mode: 'in', quantity: 1 }).expect(201);
    await syncOrganization(u.organizationId);
    const failed = (await u.api.get(`${base}/listings?productId=${p.id}`)).body.data[0];
    expect(failed.lastError).toContain('falhou');
    ml.failPut = 0;
    await u.api.put(`${base}/settings`, { syncEnabled: false }).expect(200);
    await syncOrganization(u.organizationId);
    expect(item.available_quantity).toBe(5);
    await u.api.post(`${base}/sync`).expect(409);
    await u.api.put(`${base}/settings`, { syncEnabled: true }).expect(200);
    await u.api.post(`${base}/sync`).expect(200);
    expect(item.available_quantity).toBe(6);
    await u.api.delete(`${base}/listings/${listingId}/product`).expect(204);
    await u.api.post(`/products/${p.id}/stock-movements`, { mode: 'in', quantity: 1 }).expect(201);
    await syncOrganization(u.organizationId);
    expect(item.available_quantity).toBe(6);
  });

  it('links by SKU only when the quantity is not in doubt', async () => {
    const u = await registerUser('Sku');
    const { seller } = await connect(u);
    const never = await product(u); // never counted: uses the listing
    const same = await product(u, { stockQuantity: 3 });
    const different = await product(u, { stockQuantity: 9 });
    addItem(seller, { sku: never.sku.toLowerCase(), available_quantity: 7 });
    addItem(seller, { sku: same.sku, available_quantity: 3 });
    const doubt = addItem(seller, { sku: different.sku, available_quantity: 2 });
    addItem(seller, { sku: 'OUTRO' });
    await listings(u);
    const r = await u.api.post(`${base}/listings/link-by-sku`).expect(200);
    expect(r.body).toEqual({ linked: 2, skipped: 1 });
    await syncOrganization(u.organizationId);
    expect(await stockOf(u, never.id)).toBe(7);
    expect(doubt.available_quantity).toBe(2);
    expect(ml.puts).toHaveLength(0);
  });

  it('answers notifications at once, whatever they contain', async () => {
    const send = (body: object) =>
      request(app).post(`/api/v1${base}/notifications`).send(body).expect(200);
    await send({ topic: 'orders_v2', user_id: 1, resource: '/orders/1' });
    await send({ topic: 'items', user_id: "1' OR 1=1" });
    await send({});
  });
});
