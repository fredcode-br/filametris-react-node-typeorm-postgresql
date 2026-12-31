import { createHmac } from 'node:crypto';
import { env } from '../../config/env.js';
import { dataSource } from '../../database/data-source.js';
import { ShopeeConnection } from './shopee-connection.entity.js';
import { decryptToken, encryptToken } from './shopee-crypto.js';

export class ShopeeApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ShopeeApiError';
  }

  get rateLimited() {
    return this.status === 429 || /rate_limit/i.test(this.code);
  }
}

/** The seller must authorize the application again. */
export class ShopeeReauthError extends Error {
  constructor() {
    super('A autorização da Shopee não vale mais. Conecte a loja novamente.');
    this.name = 'ShopeeReauthError';
  }
}

interface Tokens {
  access_token: string;
  refresh_token: string;
  expire_in: number;
  shop_id_list?: number[];
}

interface StockInfo {
  summary_info?: { total_reserved_stock?: number };
  seller_stock?: { location_id?: string; stock?: number }[];
  shopee_stock?: { stock?: number | string }[];
}

interface RawItem {
  item_id: number;
  item_name: string;
  item_sku?: string;
  item_status: string;
  has_model?: boolean;
  is_fulfillment_by_shopee?: boolean;
  stock_info_v2?: StockInfo;
}

interface RawModels {
  tier_variation?: { name: string; option_list: { option: string }[] }[];
  model?: {
    model_id: number;
    model_sku?: string;
    tier_index?: number[];
    is_fulfillment_by_shopee?: boolean;
    stock_info_v2?: StockInfo;
  }[];
}

export interface ShopeeVariation {
  /** Empty string when the listing has no variations. */
  id: string;
  name: string | null;
  sku: string | null;
  isFull: boolean;
  /** Units for sale kept by the seller. Goes down as soon as an order is placed. */
  quantity: number;
  /** Smallest quantity accepted: units reserved for promotions. */
  minimum: number;
  /** Warehouses of the seller. */
  locations: string[];
}

export interface ShopeeItem {
  id: string;
  title: string;
  status: 'active' | 'unlisted' | 'banned' | 'under_review' | 'closed';
  variations: ShopeeVariation[];
}

export interface ShopeeOrder {
  order_sn: string;
  order_status: string;
  create_time: number;
  fulfillment_flag?: string;
  pickup_done_time?: number | null;
  item_list?: {
    item_id: number;
    model_id?: number;
    model_quantity_purchased: number;
    cancelled_qty?: number;
  }[];
}

const TIMEOUT_MS = 15_000;
const API_PREFIX = '/api/v2';
const DAY_SECONDS = 86_400;

const seconds = (d: Date) => Math.floor(d.getTime() / 1000);

type Params = Record<string, string | number | string[]>;

/** Signed request. `shop` is left out of public calls (tokens). */
async function request<T>(
  path: string,
  { params = {}, body, shop }: { params?: Params; body?: object; shop?: ShopAccess } = {},
): Promise<T> {
  const fullPath = `${API_PREFIX}${path}`;
  const partnerId = env.SHOPEE_PARTNER_ID ?? '';
  const timestamp = Math.floor(Date.now() / 1000);
  const base = `${partnerId}${fullPath}${timestamp}${shop ? shop.token + shop.shopId : ''}`;
  const url = new URL(fullPath, env.SHOPEE_API_URL);
  url.searchParams.set('partner_id', partnerId);
  url.searchParams.set('timestamp', String(timestamp));
  url.searchParams.set(
    'sign',
    createHmac('sha256', env.SHOPEE_PARTNER_KEY ?? '')
      .update(base)
      .digest('hex'),
  );
  if (shop) {
    url.searchParams.set('access_token', shop.token);
    url.searchParams.set('shop_id', shop.shopId);
  }
  for (const [name, value] of Object.entries(params))
    for (const v of Array.isArray(value) ? value : [value])
      url.searchParams.append(name, String(v));

  let res: Response;
  try {
    res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: {
        accept: 'application/json',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ShopeeApiError(0, 'network', 'A Shopee não respondeu.');
  }
  const answer = (await res.json().catch(() => null)) as
    (T & { error?: string; message?: string; response?: T }) | null;
  // Failures may come with status 200: what tells them apart is the "error" field.
  if (!res.ok || !answer || answer.error) {
    const code = answer?.error || `http_${res.status}`;
    throw new ShopeeApiError(
      res.status,
      code,
      /sign|partner/i.test(code)
        ? 'A Shopee recusou a chave do aplicativo. Ela vence a cada 180 dias: gere outra no Console da Shopee e atualize SHOPEE_PARTNER_KEY no servidor.'
        : `Shopee (${code}): ${answer?.message || 'erro sem detalhes'}`,
    );
  }
  // Tokens and shop data come at the top level; everything else inside "response".
  return answer.response ?? answer;
}

interface ShopAccess {
  token: string;
  shopId: string;
}

/** `account` identifies who authorized: a shop, or a main account (which may have many shops). */
export const exchangeCode = (code: string, account: { shopId?: string; mainAccountId?: string }) =>
  request<Tokens>('/auth/token/get', {
    body: {
      code,
      partner_id: Number(env.SHOPEE_PARTNER_ID),
      ...(account.shopId
        ? { shop_id: Number(account.shopId) }
        : { main_account_id: Number(account.mainAccountId) }),
    },
  });

export const fetchShop = (shop: ShopAccess) =>
  request<{ shop_name?: string; expire_time?: number }>('/shop/get_shop_info', { shop });

export function applyTokens(connection: ShopeeConnection, tokens: Tokens) {
  connection.accessTokenEnc = encryptToken(tokens.access_token);
  connection.refreshTokenEnc = encryptToken(tokens.refresh_token);
  connection.tokenExpiresAt = new Date(Date.now() + tokens.expire_in * 1000);
}

/** Shopee really answers "invalid_acceess_token". */
const isTokenError = (err: unknown) =>
  err instanceof ShopeeApiError && /acc\w*_token|error_auth/i.test(err.code);

/** Answers to a refresh that mean that the authorization itself is over. */
const isAuthorizationOver = (err: unknown) =>
  err instanceof ShopeeApiError &&
  !err.rateLimited &&
  err.status < 500 &&
  (/error_auth|error_permission|token/i.test(err.code) || /refresh[_ ]?token/i.test(err.message));

const STATUS: Record<string, ShopeeItem['status']> = {
  NORMAL: 'active',
  UNLIST: 'unlisted',
  BANNED: 'banned',
  REVIEWING: 'under_review',
};

const sum = (list: { stock?: number | string }[] | undefined) =>
  (list ?? []).reduce((total, x) => total + Number(x.stock ?? 0), 0);

function variation(
  id: string,
  name: string | null,
  sku: string | undefined,
  isFull: boolean | undefined,
  stock: StockInfo | undefined,
): ShopeeVariation {
  return {
    id,
    name,
    sku: sku?.trim() || null,
    isFull: !!isFull,
    quantity: sum(stock?.seller_stock),
    minimum: Math.max(
      0,
      (stock?.summary_info?.total_reserved_stock ?? 0) - sum(stock?.shopee_stock),
    ),
    locations: (stock?.seller_stock ?? []).map((s) => s.location_id ?? '').filter(Boolean),
  };
}

/** Authenticated calls for one connection. */
export class ShopeeClient {
  constructor(private readonly connectionId: string) {}

  /**
   * Valid access token. Each refresh replaces the refresh token, so the renewal happens with the
   * connection row locked and the new pair is saved before anyone else can read it.
   */
  private async access(rejected?: string): Promise<ShopAccess> {
    const access = await dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ShopeeConnection);
      const c = await repo.findOne({
        where: { id: this.connectionId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!c || c.status !== 'active') return null;
      const reauth = async () => {
        c.status = 'reauth_required';
        c.lastError = new ShopeeReauthError().message;
        await repo.save(c);
        return null;
      };
      // The server moved to another Shopee application: the shop has to authorize that one.
      if (c.partnerId !== env.SHOPEE_PARTNER_ID) return reauth();
      const current = decryptToken(c.accessTokenEnc);
      const fresh = (c.tokenExpiresAt?.getTime() ?? 0) > Date.now() + 5 * 60_000;
      if (current && fresh && current !== rejected) return { token: current, shopId: c.shopId };
      const refresh = decryptToken(c.refreshTokenEnc);
      if (!refresh) return reauth();
      try {
        const tokens = await request<Tokens>('/auth/access_token/get', {
          body: {
            refresh_token: refresh,
            partner_id: Number(c.partnerId),
            shop_id: Number(c.shopId),
          },
        });
        applyTokens(c, tokens);
        await repo.save(c);
        return { token: tokens.access_token, shopId: c.shopId };
      } catch (err) {
        if (isAuthorizationOver(err)) return reauth();
        throw err;
      }
    });
    if (!access) throw new ShopeeReauthError();
    return access;
  }

  private async call<T>(path: string, options: { params?: Params; body?: object }): Promise<T> {
    const shop = await this.access();
    try {
      return await request<T>(path, { ...options, shop });
    } catch (err) {
      // Revoked before the expected time: renew once.
      if (isTokenError(err))
        return request<T>(path, { ...options, shop: await this.access(shop.token) });
      throw err;
    }
  }

  /** Ids of every listing of the shop that was not deleted. */
  async itemIds(): Promise<string[]> {
    const ids: string[] = [];
    for (let offset = 0, page = 0; page < 500; page++) {
      const r = await this.call<{
        item?: { item_id: number }[];
        has_next_page?: boolean;
        next_offset?: number;
      }>('/product/get_item_list', {
        params: { offset, page_size: 100, item_status: Object.keys(STATUS) },
      });
      ids.push(...(r.item ?? []).map((i) => String(i.item_id)));
      if (!r.has_next_page || !r.next_offset || r.next_offset <= offset) break;
      offset = r.next_offset;
    }
    return ids;
  }

  /**
   * Listings with their variations. Ids unknown to Shopee are in `missing`. Listings that failed
   * for another reason are in neither list, so a passing failure is not taken for a deletion.
   */
  async items(ids: string[]): Promise<{ items: ShopeeItem[]; missing: Set<string> }> {
    const items: ShopeeItem[] = [];
    const missing = new Set<string>();
    let failure: unknown;
    for (let i = 0; i < ids.length; i += 50) {
      const part = ids.slice(i, i + 50);
      const r = await this.call<{ item_list?: RawItem[] }>('/product/get_item_base_info', {
        params: { item_id_list: part.join(',') },
      });
      const found = new Map((r.item_list ?? []).map((x) => [String(x.item_id), x]));
      for (const id of part) {
        const raw = found.get(id);
        if (!raw) {
          missing.add(id);
          continue;
        }
        try {
          items.push(await this.withVariations(raw));
        } catch (err) {
          if (!(err instanceof ShopeeApiError) || err.rateLimited) throw err;
          failure ??= err;
        }
      }
    }
    if (failure && !items.length) throw failure;
    return { items, missing };
  }

  private async withVariations(raw: RawItem): Promise<ShopeeItem> {
    const item = {
      id: String(raw.item_id),
      title: raw.item_name,
      status: STATUS[raw.item_status] ?? ('closed' as const),
    };
    if (!raw.has_model || item.status === 'closed')
      return {
        ...item,
        variations: raw.has_model
          ? []
          : [variation('', null, raw.item_sku, raw.is_fulfillment_by_shopee, raw.stock_info_v2)],
      };
    const r = await this.call<RawModels>('/product/get_model_list', {
      params: { item_id: raw.item_id },
    });
    return {
      ...item,
      variations: (r.model ?? []).map((m) =>
        variation(
          String(m.model_id),
          (m.tier_index ?? [])
            .map((option, tier) => {
              const t = r.tier_variation?.[tier];
              return t && `${t.name}: ${t.option_list[option]?.option ?? '—'}`;
            })
            .filter(Boolean)
            .join(', ') || null,
          m.model_sku || raw.item_sku,
          m.is_fulfillment_by_shopee,
          m.stock_info_v2,
        ),
      ),
    };
  }

  /** Null when the listing no longer exists. */
  async item(id: string): Promise<ShopeeItem | null> {
    return (await this.items([id])).items[0] ?? null;
  }

  /** Orders changed since `from`, any status. Buyer data is never requested. */
  async ordersUpdatedSince(from: Date): Promise<ShopeeOrder[]> {
    const ids = new Set<string>();
    const end = seconds(new Date());
    // Shopee accepts at most 15 days per search.
    for (let start = seconds(from); start < end; start += 14 * DAY_SECONDS) {
      let cursor = '';
      for (let page = 0; page < 1000; page++) {
        const r = await this.call<{
          more?: boolean;
          next_cursor?: string;
          order_list?: { order_sn: string }[];
        }>('/order/get_order_list', {
          params: {
            time_range_field: 'update_time',
            time_from: start,
            time_to: Math.min(end, start + 14 * DAY_SECONDS),
            page_size: 100,
            cursor,
          },
        });
        for (const o of r.order_list ?? []) ids.add(o.order_sn);
        if (!r.more || !r.next_cursor) break;
        cursor = r.next_cursor;
      }
    }
    const all = [...ids];
    const orders: ShopeeOrder[] = [];
    for (let i = 0; i < all.length; i += 50) {
      const r = await this.call<{ order_list?: ShopeeOrder[] }>('/order/get_order_detail', {
        params: {
          order_sn_list: all.slice(i, i + 50).join(','),
          response_optional_fields: 'item_list,fulfillment_flag,pickup_done_time',
        },
      });
      orders.push(...(r.order_list ?? []));
    }
    return orders;
  }

  async setQuantity(itemId: string, v: ShopeeVariation, quantity: number): Promise<void> {
    const send = async (locationId?: string) => {
      const r = await this.call<{ failure_list?: { failed_reason?: string }[] }>(
        '/product/update_stock',
        {
          body: {
            item_id: Number(itemId),
            stock_list: [
              {
                model_id: Number(v.id || 0),
                seller_stock: [
                  { ...(locationId ? { location_id: locationId } : {}), stock: quantity },
                ],
              },
            ],
          },
        },
      );
      const failed = r.failure_list?.[0];
      if (failed)
        throw new ShopeeApiError(
          200,
          'update_stock',
          `Shopee: ${failed.failed_reason ?? 'a quantidade foi recusada'}`,
        );
    };
    try {
      await send();
    } catch (err) {
      // Shops with a registered warehouse must say which one.
      const wantsLocation =
        err instanceof ShopeeApiError && /location/i.test(err.code + err.message);
      if (!wantsLocation || v.locations.length !== 1) throw err;
      await send(v.locations[0]);
    }
  }
}
