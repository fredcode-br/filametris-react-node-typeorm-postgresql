import {
  booleanish,
  idParamsSchema,
  supplyCategorySchema,
  supplyListQuerySchema,
  supplyPurchaseSchema,
  supplySchema,
} from '@filametris/shared';
import { Router } from 'express';
import { z } from 'zod';
import { archiveRoutes } from '../../lib/crud-routes.js';
import { route } from '../../lib/http.js';
import * as service from './supplies.service.js';

export const suppliesRouter = Router();
const tag = 'Insumos';

route(suppliesRouter, {
  method: 'get',
  path: '/supply-categories',
  tag,
  summary: 'Categorias de insumos',
  query: z.object({ archived: booleanish().optional() }),
  handler: async ({ ctx, query }) => ({
    data: await service.listCategories(ctx, query.archived === true),
  }),
});
route(suppliesRouter, {
  method: 'post',
  path: '/supply-categories',
  tag,
  summary: 'Criar categoria de insumo',
  status: 201,
  body: supplyCategorySchema,
  handler: ({ ctx, body }) => service.createCategory(ctx, body),
});
route(suppliesRouter, {
  method: 'put',
  path: '/supply-categories/:id',
  tag,
  summary: 'Renomear categoria de insumo',
  params: idParamsSchema,
  body: supplyCategorySchema,
  handler: ({ ctx, params, body }) => service.updateCategory(ctx, params.id, body),
});
archiveRoutes(suppliesRouter, '/supply-categories', tag, 'categoria', service.setCategoryArchived);

route(suppliesRouter, {
  method: 'get',
  path: '/supplies',
  tag,
  summary: 'Listar insumos (com custo unitário de referência)',
  query: supplyListQuerySchema,
  handler: ({ ctx, query }) => service.listSupplies(ctx, query),
});
route(suppliesRouter, {
  method: 'get',
  path: '/supplies/:id',
  tag,
  summary: 'Detalhe do insumo com histórico de compras',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.getSupply(ctx, params.id),
});
route(suppliesRouter, {
  method: 'post',
  path: '/supplies',
  tag,
  summary: 'Cadastrar insumo (com compra inicial opcional)',
  status: 201,
  body: supplySchema,
  handler: ({ ctx, body }) => service.createSupply(ctx, body),
});
route(suppliesRouter, {
  method: 'put',
  path: '/supplies/:id',
  tag,
  summary: 'Editar insumo',
  params: idParamsSchema,
  body: supplySchema,
  handler: ({ ctx, params, body }) => service.updateSupply(ctx, params.id, body),
});
route(suppliesRouter, {
  method: 'post',
  path: '/supplies/:id/duplicate',
  tag,
  summary: 'Duplicar insumo',
  status: 201,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.duplicateSupply(ctx, params.id),
});
route(suppliesRouter, {
  method: 'delete',
  path: '/supplies/:id',
  tag,
  summary: 'Excluir insumo sem uso',
  status: 204,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.deleteSupply(ctx, params.id),
});
archiveRoutes(suppliesRouter, '/supplies', tag, 'insumo', service.setSupplyArchived);

route(suppliesRouter, {
  method: 'post',
  path: '/supplies/:id/purchases',
  tag,
  summary: 'Registrar aquisição de insumo',
  status: 201,
  params: idParamsSchema,
  body: supplyPurchaseSchema,
  handler: ({ ctx, params, body }) => service.addPurchase(ctx, params.id, body),
});
route(suppliesRouter, {
  method: 'post',
  path: '/supplies/:id/purchases/:purchaseId/cancel',
  tag,
  summary: 'Cancelar aquisição de insumo',
  params: idParamsSchema.extend({ purchaseId: z.uuid() }),
  handler: ({ ctx, params }) => service.cancelPurchase(ctx, params.id, params.purchaseId),
});
