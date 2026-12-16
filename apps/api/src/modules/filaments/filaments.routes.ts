import {
  booleanish,
  filamentListQuerySchema,
  filamentMaterialSchema,
  filamentPurchaseSchema,
  filamentSchema,
  idParamsSchema,
} from '@filametris/shared';
import { Router } from 'express';
import { z } from 'zod';
import { archiveRoutes } from '../../lib/crud-routes.js';
import { route } from '../../lib/http.js';
import * as service from './filaments.service.js';

export const filamentsRouter = Router();
const tag = 'Filamentos';

route(filamentsRouter, {
  method: 'get',
  path: '/filament-materials',
  tag,
  summary: 'Tipos de material',
  query: z.object({ archived: booleanish().optional() }),
  handler: async ({ ctx, query }) => ({
    data: await service.listMaterials(ctx, query.archived === true),
  }),
});
route(filamentsRouter, {
  method: 'post',
  path: '/filament-materials',
  tag,
  summary: 'Criar tipo de material',
  status: 201,
  body: filamentMaterialSchema,
  handler: ({ ctx, body }) => service.createMaterial(ctx, body),
});
route(filamentsRouter, {
  method: 'put',
  path: '/filament-materials/:id',
  tag,
  summary: 'Editar tipo de material',
  params: idParamsSchema,
  body: filamentMaterialSchema,
  handler: ({ ctx, params, body }) => service.updateMaterial(ctx, params.id, body),
});
archiveRoutes(
  filamentsRouter,
  '/filament-materials',
  tag,
  'tipo de material',
  service.setMaterialArchived,
);

route(filamentsRouter, {
  method: 'get',
  path: '/filaments',
  tag,
  summary: 'Listar filamentos (com preço por kg/g, comprimento e preço médio)',
  query: filamentListQuerySchema,
  handler: ({ ctx, query }) => service.listFilaments(ctx, query),
});
route(filamentsRouter, {
  method: 'get',
  path: '/filaments/:id',
  tag,
  summary: 'Detalhe do filamento com histórico de compras',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.getFilament(ctx, params.id),
});
route(filamentsRouter, {
  method: 'post',
  path: '/filaments',
  tag,
  summary: 'Cadastrar filamento',
  status: 201,
  body: filamentSchema,
  handler: ({ ctx, body }) => service.createFilament(ctx, body),
});
route(filamentsRouter, {
  method: 'put',
  path: '/filaments/:id',
  tag,
  summary: 'Editar filamento',
  params: idParamsSchema,
  body: filamentSchema,
  handler: ({ ctx, params, body }) => service.updateFilament(ctx, params.id, body),
});
route(filamentsRouter, {
  method: 'post',
  path: '/filaments/:id/duplicate',
  tag,
  summary: 'Duplicar filamento',
  status: 201,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.duplicateFilament(ctx, params.id),
});
route(filamentsRouter, {
  method: 'delete',
  path: '/filaments/:id',
  tag,
  summary: 'Excluir filamento sem compras nem uso em projetos',
  status: 204,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.deleteFilament(ctx, params.id),
});
archiveRoutes(filamentsRouter, '/filaments', tag, 'filamento', service.setFilamentArchived);

route(filamentsRouter, {
  method: 'post',
  path: '/filaments/:id/purchases',
  tag,
  summary: 'Registrar aquisição',
  status: 201,
  params: idParamsSchema,
  body: filamentPurchaseSchema,
  handler: ({ ctx, params, body }) => service.addPurchase(ctx, params.id, body),
});
route(filamentsRouter, {
  method: 'post',
  path: '/filaments/:id/purchases/:purchaseId/cancel',
  tag,
  summary: 'Cancelar aquisição (sai do preço médio)',
  params: idParamsSchema.extend({ purchaseId: z.uuid() }),
  handler: ({ ctx, params }) => service.cancelPurchase(ctx, params.id, params.purchaseId),
});
