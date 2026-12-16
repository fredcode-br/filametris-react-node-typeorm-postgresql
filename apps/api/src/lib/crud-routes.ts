import { idParamsSchema } from '@filametris/shared';
import type { Router } from 'express';
import type { RequestContext } from './context.js';
import { route } from './http.js';

/** Registers POST /<base>/:id/archive and /restore. */
export function archiveRoutes(
  router: Router,
  base: string,
  tag: string,
  label: string,
  handler: (ctx: RequestContext, id: string, archived: boolean) => Promise<unknown>,
) {
  for (const archived of [true, false]) {
    route(router, {
      method: 'post',
      path: `${base}/:id/${archived ? 'archive' : 'restore'}`,
      tag,
      summary: `${archived ? 'Arquivar' : 'Restaurar'} ${label}`,
      params: idParamsSchema,
      handler: ({ ctx, params }) => handler(ctx, params.id, archived),
    });
  }
}
