import { idParamsSchema, listQuerySchema, packagingSchema } from '@filametris/shared';
import { Router } from 'express';
import { archiveRoutes } from '../../lib/crud-routes.js';
import { route } from '../../lib/http.js';
import * as service from './packagings.service.js';

export const packagingsRouter = Router();
const tag = 'Embalagens';

route(packagingsRouter, {
  method: 'get',
  path: '/packagings',
  tag,
  summary: 'Listar embalagens (com custo atual)',
  query: listQuerySchema,
  handler: ({ ctx, query }) => service.listPackagings(ctx, query),
});
route(packagingsRouter, {
  method: 'get',
  path: '/packagings/:id',
  tag,
  summary: 'Detalhe da embalagem com itens e custos',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.getPackaging(ctx, params.id),
});
route(packagingsRouter, {
  method: 'post',
  path: '/packagings',
  tag,
  summary: 'Criar modelo de embalagem',
  status: 201,
  body: packagingSchema,
  handler: ({ ctx, body }) => service.createPackaging(ctx, body),
});
route(packagingsRouter, {
  method: 'put',
  path: '/packagings/:id',
  tag,
  summary: 'Editar embalagem e seus insumos',
  params: idParamsSchema,
  body: packagingSchema,
  handler: ({ ctx, params, body }) => service.updatePackaging(ctx, params.id, body),
});
route(packagingsRouter, {
  method: 'post',
  path: '/packagings/:id/duplicate',
  tag,
  summary: 'Duplicar embalagem',
  status: 201,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.duplicatePackaging(ctx, params.id),
});
route(packagingsRouter, {
  method: 'delete',
  path: '/packagings/:id',
  tag,
  summary: 'Excluir embalagem não usada em projetos',
  status: 204,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.deletePackaging(ctx, params.id),
});
archiveRoutes(packagingsRouter, '/packagings', tag, 'embalagem', service.setPackagingArchived);
