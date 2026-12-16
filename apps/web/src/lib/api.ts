import type { ApiErrorBody, AuthResponse, FilePurpose, StoredFileDto } from '@filametris/shared';

const BASE = `${(import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')}/api/v1`;

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: ApiErrorBody['error']['details'],
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Field errors as { path: message } (validation errors only). */
  get fieldErrors(): Record<string, string> {
    if (!Array.isArray(this.details)) return {};
    return Object.fromEntries(this.details.map((d) => [d.path, d.message]));
  }
}

let accessToken: string | null = null;
let refreshing: Promise<AuthResponse | null> | null = null;
let onSessionChange: ((session: AuthResponse | null) => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

/** The auth provider registers here to hear about refreshed or expired sessions. */
export function registerSessionListener(fn: (session: AuthResponse | null) => void) {
  onSessionChange = fn;
}

type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
  /** Skip the automatic refresh-and-retry on 401 (used by the auth endpoints). */
  noRefresh?: boolean;
}

export function buildUrl(path: string, query?: Query): string {
  const url = `${BASE}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function toError(res: Response): Promise<ApiError> {
  let body: ApiErrorBody | null = null;
  try {
    body = (await res.json()) as ApiErrorBody;
  } catch {
    /* not JSON */
  }
  if (body?.error)
    return new ApiError(res.status, body.error.code, body.error.message, body.error.details);
  if (res.status === 429)
    return new ApiError(429, 'RATE_LIMITED', 'Muitas tentativas. Aguarde um pouco.');
  return new ApiError(
    res.status,
    'HTTP_ERROR',
    res.status >= 500
      ? 'O servidor não respondeu como esperado. Tente novamente em instantes.'
      : 'Não foi possível concluir a operação.',
  );
}

/** Uses the httpOnly refresh cookie to get a new access token. One request at a time. */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(buildUrl('/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        accessToken = null;
        return null;
      }
      const session = (await res.json()) as AuthResponse;
      accessToken = session.accessToken;
      return session;
    } catch {
      return null;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

async function send(path: string, opts: RequestOptions, init?: RequestInit): Promise<Response> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const isForm = opts.body instanceof FormData;
  if (opts.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      headers,
      credentials: 'include',
      signal: opts.signal,
      body:
        opts.body === undefined
          ? undefined
          : isForm
            ? (opts.body as FormData)
            : JSON.stringify(opts.body),
      ...init,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(0, 'NETWORK', 'Sem conexão com o servidor. Verifique sua internet.');
  }
  if (res.status === 401 && !opts.noRefresh) {
    const session = await refreshSession();
    onSessionChange?.(session);
    if (session) return send(path, { ...opts, noRefresh: true }, init);
  }
  return res;
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await send(path, opts);
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const http = {
  get: <T>(path: string, query?: Query) => api<T>(path, { query }),
  post: <T>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body?: unknown) => api<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) => api<T>(path, { method: 'PATCH', body }),
  delete: <T = void>(path: string) => api<T>(path, { method: 'DELETE' }),
};

export async function uploadFile(file: File, purpose: FilePurpose): Promise<StoredFileDto> {
  const form = new FormData();
  form.append('file', file);
  return api<StoredFileDto>('/files', { method: 'POST', body: form, query: { purpose } });
}

/** Opens a stored file (receipt, image, print file) in a new tab through a temporary URL. */
export async function openStoredFile(id: string) {
  const win = window.open('', '_blank');
  try {
    const { url } = await http.get<{ url: string }>(`/files/${id}/url`);
    if (win) win.location.href = url;
    else window.location.href = url;
  } catch (err) {
    win?.close();
    throw err;
  }
}

/** Downloads an authenticated endpoint (CSV export) as a file. */
export async function downloadFile(path: string, query: Query, filename: string) {
  const res = await send(path, { query });
  if (!res.ok) throw await toError(res);
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return 'Algo deu errado. Tente novamente.';
}
