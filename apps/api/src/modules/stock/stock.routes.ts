import {
  idParamsSchema,
  stockAdjustSchema,
  stockMovementListQuerySchema,
} from '@filametris/shared';
import { Router } from 'express';
import { route } from '../../lib/http.js';
import * as service from './stock.service.js';

export const stockRouter = Router();
const tag = 'Estoque';

route(stockRouter, {
  method: 'get',
  path: '/products/:id/stock-movements',
  tag,
  summary: 'Movimentações de estoque do produto',
  params: idParamsSchema,
  query: stockMovementListQuerySchema,
  handler: ({ ctx, params, query }) => service.listMovements(ctx, params.id, query),
});
route(stockRouter, {
  method: 'post',
  path: '/products/:id/stock-movements',
  tag,
  summary: 'Lançar entrada, saída ou contagem de estoque',
  status: 201,
  params: idParamsSchema,
  body: stockAdjustSchema,
  handler: ({ ctx, params, body }) => service.adjustStock(ctx, params.id, body),
});
