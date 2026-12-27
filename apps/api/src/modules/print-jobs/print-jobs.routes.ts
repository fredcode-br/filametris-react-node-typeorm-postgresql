import {
  idParamsSchema,
  printJobListQuerySchema,
  printJobPostStockSchema,
  printJobSchema,
} from '@filametris/shared';
import { Router } from 'express';
import { route } from '../../lib/http.js';
import * as service from './print-jobs.service.js';

export const printJobsRouter = Router();
const tag = 'Impressões';

route(printJobsRouter, {
  method: 'get',
  path: '/print-jobs',
  tag,
  summary: 'Listar impressões',
  query: printJobListQuerySchema,
  handler: ({ ctx, query }) => service.listPrintJobs(ctx, query),
});
route(printJobsRouter, {
  method: 'get',
  path: '/print-jobs/:id',
  tag,
  summary: 'Detalhe da impressão',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.getPrintJob(ctx, params.id),
});
route(printJobsRouter, {
  method: 'post',
  path: '/print-jobs',
  tag,
  summary: 'Lançar impressão de um projeto',
  status: 201,
  body: printJobSchema,
  handler: ({ ctx, body }) => service.createPrintJob(ctx, body),
});
route(printJobsRouter, {
  method: 'put',
  path: '/print-jobs/:id',
  tag,
  summary: 'Editar impressão (status, peças que resultaram)',
  params: idParamsSchema,
  body: printJobSchema,
  handler: ({ ctx, params, body }) => service.updatePrintJob(ctx, params.id, body),
});
route(printJobsRouter, {
  method: 'delete',
  path: '/print-jobs/:id',
  tag,
  summary: 'Excluir impressão fora do estoque',
  status: 204,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.deletePrintJob(ctx, params.id),
});
route(printJobsRouter, {
  method: 'post',
  path: '/print-jobs/:id/stock',
  tag,
  summary: 'Lançar o resultado no estoque do produto (e nos anúncios vinculados)',
  params: idParamsSchema,
  body: printJobPostStockSchema,
  handler: ({ ctx, params, body }) => service.postToStock(ctx, params.id, body),
});
route(printJobsRouter, {
  method: 'delete',
  path: '/print-jobs/:id/stock',
  tag,
  summary: 'Estornar o lançamento no estoque',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.reverseStock(ctx, params.id),
});
