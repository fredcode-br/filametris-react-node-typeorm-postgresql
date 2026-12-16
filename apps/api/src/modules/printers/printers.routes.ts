import { idParamsSchema, printerListQuerySchema, printerSchema } from '@filametris/shared';
import { Router } from 'express';
import { archiveRoutes } from '../../lib/crud-routes.js';
import { route } from '../../lib/http.js';
import * as service from './printers.service.js';

export const printersRouter = Router();
const tag = 'Impressoras';

route(printersRouter, {
  method: 'get',
  path: '/printers',
  tag,
  summary: 'Listar impressoras (com custos por hora)',
  query: printerListQuerySchema,
  handler: ({ ctx, query }) => service.listPrinters(ctx, query),
});
route(printersRouter, {
  method: 'get',
  path: '/printers/:id',
  tag,
  summary: 'Detalhe da impressora',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.getPrinter(ctx, params.id),
});
route(printersRouter, {
  method: 'post',
  path: '/printers',
  tag,
  summary: 'Cadastrar impressora (consumo em kWh/h ou potência em W)',
  status: 201,
  body: printerSchema,
  handler: ({ ctx, body }) => service.createPrinter(ctx, body),
});
route(printersRouter, {
  method: 'put',
  path: '/printers/:id',
  tag,
  summary: 'Editar impressora',
  params: idParamsSchema,
  body: printerSchema,
  handler: ({ ctx, params, body }) => service.updatePrinter(ctx, params.id, body),
});
route(printersRouter, {
  method: 'post',
  path: '/printers/:id/duplicate',
  tag,
  summary: 'Duplicar impressora',
  status: 201,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.duplicatePrinter(ctx, params.id),
});
route(printersRouter, {
  method: 'delete',
  path: '/printers/:id',
  tag,
  summary: 'Excluir impressora não usada em projetos',
  status: 204,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.deletePrinter(ctx, params.id),
});
archiveRoutes(printersRouter, '/printers', tag, 'impressora', service.setPrinterArchived);
