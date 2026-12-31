import { env } from '../../config/env.js';
import { dataSource } from '../../database/data-source.js';
import { decryptToken, encryptToken } from './ml-crypto.js';
import { MlConnection } from './ml-connection.entity.js';

export class MlApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'MlApiError';
  }
}

/** The seller must authorize the application again. */
export class MlReauthError extends Error {
  constructor() {
    super('A autorização do Mercado Livre expirou. Conecte a conta novamente.');
    this.name = 'MlReauthError';
  }
}

export interface MlTokens {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  user_id: number;
}

export interface MlAttribute {
  id: string;
  name?: string;
  value_name?: string | null;
}

export interface MlItem {
  id: string;
  title: string;
  status: string;
  available_quantity: number;
  permalink?: string;
  seller_custom_field?: string | null;
  attributes?: MlAttribute[];
  shipping?: { logistic_type?: string | null } | null;
  variations?: {
    id: number;
    available_quantity: number;
    seller_custom_field?: string | null;
    attributes?: MlAttribute[];
    attribute_combinations?: MlAttribute[];
  }[];
}

export interface MlOrder {
  id: number;
  status: string;
  date_created: string;
  tags?: string[];
  shipping?: { id?: number | null } | null;
  order_items: {
    quantity: number;
    item: { id: string; variation_id?: number | null };
  }[];
}

const TIMEOUT_MS = 15_000;

async function request<T>(path: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.ML_API_URL}${path}`, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new MlApiError(0, 'network', 'O Mercado Livre não respondeu.');
  }
  const body = (await res.json().catch(() => null)) as
    (T & { message?: string; error?: string }) | null;
  if (!res.ok) {
    throw new MlApiError(
      res.status,
      body?.error ?? 'error',
      `Mercado Livre (${res.status}): ${body?.message ?? body?.error ?? 'erro sem detalhes'}`,
    );
  }
  return body as T;
}

const tokenRequest = (params: Record<string, string>) =>
  request<MlTokens>('/oauth/token', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: env.ML_CLIENT_ID ?? '',
      client_secret: env.ML_CLIENT_SECRET ?? '',
      ...params,
    }),
  });

export const exchangeCode = (code: string, redirectUri: string, codeVerifier: string) =>
  tokenRequest({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
  });

export const fetchMe = (accessToken: string) =>
  request<{ id: number; nickname: string }>('/users/me', {
    headers: { authorization: `Bearer ${accessToken}` },
  });

export function applyTokens(connection: MlConnection, tokens: MlTokens) {
  connection.accessTokenEnc = encryptToken(tokens.access_token);
  if (tokens.refresh_token) connection.refreshTokenEnc = encryptToken(tokens.refresh_token);
  connection.tokenExpiresAt = new Date(Date.now() + tokens.expires_in * 1000);
}

/** Authenticated calls for one connection. */
export class MlClient {
  constructor(private readonly connectionId: string) {}

  /**
   * Valid access token. Refresh tokens work only once, so the renewal happens with the
   * connection row locked and the new pair is saved before anyone else can read it.
   */
  private async accessToken(rejected?: string): Promise<string> {
    const token = await dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MlConnection);
      const c = await repo.findOne({
        where: { id: this.connectionId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!c || c.status !== 'active') return null;
      const current = decryptToken(c.accessTokenEnc);
      const fresh = (c.tokenExpiresAt?.getTime() ?? 0) > Date.now() + 5 * 60_000;
      if (current && fresh && current !== rejected) return current;
      const refresh = decryptToken(c.refreshTokenEnc);
      try {
        if (!refresh) throw new MlApiError(400, 'invalid_grant', 'Sem refresh token');
        const tokens = await tokenRequest({ grant_type: 'refresh_token', refresh_token: refresh });
        applyTokens(c, tokens);
        await repo.save(c);
        return tokens.access_token;
      } catch (err) {
        if (!(err instanceof MlApiError) || err.code !== 'invalid_grant') throw err;
        c.status = 'reauth_required';
        c.lastError = new MlReauthError().message;
        await repo.save(c);
        return null;
      }
    });
    if (!token) throw new MlReauthError();
    return token;
  }

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const send = (token: string) =>
      request<T>(path, {
        ...init,
        headers: {
          accept: 'application/json',
          authorization: `Bearer ${token}`,
          ...(init.body ? { 'content-type': 'application/json' } : {}),
        },
      });
    const token = await this.accessToken();
    try {
      return await send(token);
    } catch (err) {
      // Revoked before the expected time: renew once.
      if (err instanceof MlApiError && err.status === 401)
        return send(await this.accessToken(token));
      throw err;
    }
  }

  /** Ids of every listing of the seller (scan mode has no 1,000 limit). */
  async itemIds(userId: string): Promise<string[]> {
    const ids: string[] = [];
    let scroll = '';
    for (let page = 0; page < 200; page++) {
      const r = await this.call<{ results: string[]; scroll_id?: string | null }>(
        `/users/${userId}/items/search?search_type=scan&limit=100${scroll && `&scroll_id=${encodeURIComponent(scroll)}`}`,
      );
      ids.push(...r.results);
      if (!r.results.length || !r.scroll_id) break;
      scroll = r.scroll_id;
    }
    return ids;
  }

  /**
   * Many listings at once, 20 per request. `/items?ids=` was retired (410) in favour of
   * `/items/bulk`, which answers with `status_code` instead of `code`.
   * `missing` has only the ids that no longer exist (404). Ids that failed for another reason are
   * in neither list, so that a passing failure is not taken for a deleted listing.
   */
  async items(ids: string[]): Promise<{ items: MlItem[]; missing: Set<string> }> {
    const items: MlItem[] = [];
    const missing = new Set<string>();
    let failure: number | null = null;
    for (let i = 0; i < ids.length; i += 20) {
      const part = await this.call<{ id: string; status_code: number; body?: MlItem }[]>(
        `/items/bulk?ids=${ids.slice(i, i + 20).join(',')}&include_attributes=all`,
      );
      for (const r of part) {
        if (r.status_code === 200 && r.body) items.push(r.body);
        else if (r.status_code === 404) missing.add(r.id);
        else failure ??= r.status_code ?? 0;
      }
    }
    if (failure !== null && !items.length)
      throw new MlApiError(
        failure,
        'items_unavailable',
        `Mercado Livre (${failure}): não foi possível ler os anúncios.`,
      );
    return { items, missing };
  }

  item(id: string) {
    return this.call<MlItem>(`/items/${id}?include_attributes=all`);
  }

  /** Orders of the seller changed since `from`, any status. */
  async ordersUpdatedSince(userId: string, from: Date): Promise<MlOrder[]> {
    const orders: MlOrder[] = [];
    const query = `/orders/search?seller=${userId}&order.date_last_updated.from=${encodeURIComponent(from.toISOString())}&sort=date_asc&limit=50`;
    for (let offset = 0; ; offset += 50) {
      const r = await this.call<{ results: MlOrder[]; paging: { total: number } }>(
        `${query}&offset=${offset}`,
      );
      orders.push(...r.results);
      if (!r.results.length || offset + 50 >= r.paging.total) return orders;
    }
  }

  /** Null when the shipment does not exist or is not visible to the seller. */
  async shipment(id: number): Promise<{ status?: string; logistic_type?: string | null } | null> {
    try {
      return await this.call(`/shipments/${id}`);
    } catch (err) {
      if (err instanceof MlApiError && (err.status === 404 || err.status === 403)) return null;
      throw err;
    }
  }

  /** Variations left out of the request would be deleted by Mercado Livre, so all are sent. */
  async setQuantity(item: MlItem, variationId: string, quantity: number): Promise<void> {
    const body = variationId
      ? {
          variations: (item.variations ?? []).map((v) =>
            String(v.id) === variationId
              ? { id: v.id, available_quantity: quantity }
              : { id: v.id },
          ),
        }
      : { available_quantity: quantity };
    await this.call(`/items/${item.id}`, { method: 'PUT', body: JSON.stringify(body) });
  }
}
