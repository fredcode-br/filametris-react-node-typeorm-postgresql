import { booleanish, idParamsSchema, unitSchema } from '@filametris/shared';
import { Router } from 'express';
import { z } from 'zod';
import { route } from '../../lib/http.js';
import * as service from './units.service.js';

export const unitsRouter = Router();
const tag = 'Unidades de medida';

route(unitsRouter, {
  method: 'get',
  path: '/units',
  tag,
  summary: 'Unidades do sistema e personalizadas',
  query: z.object({ archived: booleanish().optional() }),
  handler: async ({ ctx, query }) => ({
    data: await service.listUnits(ctx, query.archived === true),
  }),
});

route(unitsRouter, {
  method: 'post',
  path: '/units',
  tag,
  summary: 'Criar unidade personalizada',
  status: 201,
  body: unitSchema,
  handler: ({ ctx, body }) => service.createUnit(ctx, body),
});

route(unitsRouter, {
  method: 'put',
  path: '/units/:id',
  tag,
  summary: 'Renomear unidade personalizada',
  params: idParamsSchema,
  body: unitSchema,
  handler: ({ ctx, params, body }) => service.updateUnit(ctx, params.id, body),
});

for (const archived of [true, false]) {
  route(unitsRouter, {
    method: 'post',
    path: `/units/:id/${archived ? 'archive' : 'restore'}`,
    tag,
    summary: archived ? 'Arquivar unidade' : 'Restaurar unidade',
    params: idParamsSchema,
    handler: ({ ctx, params }) => service.setUnitArchived(ctx, params.id, archived),
  });
}
