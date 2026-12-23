import { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import type { NextFunction, Request, Response, Router } from 'express';
import type { ZodType, z } from 'zod';
import { dataSource } from '../database/data-source.js';
import { RequestContext } from './context.js';
import { forbidden, unauthorized, validationError } from './errors.js';

export const registry = new OpenAPIRegistry();
registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
});

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

type Infer<S> = S extends ZodType ? z.output<S> : undefined;

export interface HandlerArgs<B, Q, P> {
  req: Request;
  res: Response;
  ctx: RequestContext;
  body: B;
  query: Q;
  params: P;
}

export interface RouteDefinition<BS, QS, PS> {
  method: Method;
  /** Express path relative to /api/v1, e.g. "/filaments/:id". */
  path: string;
  tag: string;
  summary: string;
  description?: string;
  body?: BS;
  query?: QS;
  params?: PS;
  /** Default true. Public routes receive a context without organization. */
  auth?: boolean;
  roles?: string[];
  /** Success status (default 200; 201 for POST creating resources if set). */
  status?: number;
  /** When true the handler writes the response itself. */
  raw?: boolean;
  /** Extra express middlewares (e.g. rate limit, upload). */
  middlewares?: ((req: Request, res: Response, next: NextFunction) => void)[];
  handler: (args: HandlerArgs<Infer<BS>, Infer<QS>, Infer<PS>>) => Promise<unknown> | unknown;
}

function parse<S extends ZodType | undefined>(schema: S, data: unknown): Infer<S> {
  if (!schema) return undefined as Infer<S>;
  const result = schema.safeParse(data);
  if (!result.success) throw validationError(result.error);
  return result.data as Infer<S>;
}

const toOpenApiPath = (path: string) => `/api/v1${path.replace(/:([A-Za-z0-9_]+)/g, '{$1}')}`;

/** Declares an endpoint: Express route + Zod validation + OpenAPI documentation in one place. */
export function route<
  BS extends ZodType | undefined = undefined,
  QS extends ZodType | undefined = undefined,
  PS extends ZodType | undefined = undefined,
>(router: Router, def: RouteDefinition<BS, QS, PS>): void {
  const requiresAuth = def.auth !== false;
  const status = def.status ?? 200;

  try {
    registry.registerPath({
      method: def.method,
      path: toOpenApiPath(def.path),
      tags: [def.tag],
      summary: def.summary,
      description: def.description,
      security: requiresAuth ? [{ bearerAuth: [] }] : undefined,
      request: {
        ...(def.params ? { params: def.params as never } : {}),
        ...(def.query ? { query: def.query as never } : {}),
        ...(def.body
          ? { body: { content: { 'application/json': { schema: def.body as never } } } }
          : {}),
      },
      responses: {
        [status]: { description: 'Sucesso' },
        ...(def.body || def.query ? { 422: { description: 'Dados inválidos' } } : {}),
        ...(requiresAuth ? { 401: { description: 'Não autenticado' } } : {}),
      },
    });
  } catch {
    // Documentation must never prevent the API from starting.
  }

  const handler = async (req: Request, res: Response) => {
    if (requiresAuth && !req.auth) throw unauthorized();
    if (def.roles && req.auth && !def.roles.includes(req.auth.role)) throw forbidden();
    const ctx = new RequestContext(
      req.auth ?? { userId: '', organizationId: '', role: '', timezone: 'America/Sao_Paulo' },
      dataSource.manager,
      req.ip ?? null,
    );
    const result = await def.handler({
      req,
      res,
      ctx,
      body: parse(def.body, req.body) as Infer<BS>,
      query: parse(def.query, req.query) as Infer<QS>,
      params: parse(def.params, req.params) as Infer<PS>,
    });
    if (def.raw) return;
    if (result === undefined || status === 204) {
      res.status(204).end();
      return;
    }
    res.status(status).json(result);
  };

  router[def.method](def.path, ...(def.middlewares ?? []), handler);
}
