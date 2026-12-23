import {
  idParamsSchema,
  priceSimulationSchema,
  projectFileSchema,
  projectListQuerySchema,
  projectSchema,
} from '@filametris/shared';
import { Router } from 'express';
import { z } from 'zod';
import { route } from '../../lib/http.js';
import * as service from './projects.service.js';

export const projectsRouter = Router();
const tag = 'Projetos';

route(projectsRouter, {
  method: 'get',
  path: '/projects',
  tag,
  summary: 'Listar projetos com o último cálculo',
  query: projectListQuerySchema,
  handler: ({ ctx, query }) => service.listProjects(ctx, query),
});
route(projectsRouter, {
  method: 'get',
  path: '/projects/reference-data',
  tag,
  summary:
    'Valores de referência atuais (custos de cadastros, parâmetros e perfis) para cálculo em tempo real',
  query: z.object({ projectId: z.uuid().optional() }),
  handler: ({ ctx, query }) => service.referenceDataFor(ctx, query.projectId),
});
route(projectsRouter, {
  method: 'post',
  path: '/projects/preview',
  tag,
  summary: 'Calcular sem salvar (validação no servidor)',
  body: projectSchema,
  handler: ({ ctx, body }) => service.preview(ctx, body),
});
route(projectsRouter, {
  method: 'get',
  path: '/projects/:id',
  tag,
  summary: 'Detalhe do projeto',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.getProject(ctx, params.id),
});
route(projectsRouter, {
  method: 'post',
  path: '/projects',
  tag,
  summary: 'Criar projeto (o servidor recalcula ao salvar)',
  status: 201,
  body: projectSchema,
  handler: ({ ctx, body }) => service.createProject(ctx, body),
});
route(projectsRouter, {
  method: 'put',
  path: '/projects/:id',
  tag,
  summary: 'Salvar projeto (recalcula; dados completos → Calculado)',
  params: idParamsSchema,
  body: projectSchema,
  handler: ({ ctx, params, body }) => service.updateProject(ctx, params.id, body),
});
route(projectsRouter, {
  method: 'post',
  path: '/projects/:id/finalize',
  tag,
  summary: 'Finalizar (grava versão imutável)',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.finalizeProject(ctx, params.id),
});
route(projectsRouter, {
  method: 'post',
  path: '/projects/:id/recalculate',
  tag,
  summary: 'Recalcular projeto finalizado com valores atuais (nova versão)',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.recalculateFinalized(ctx, params.id),
});
route(projectsRouter, {
  method: 'post',
  path: '/projects/:id/reopen',
  tag,
  summary: 'Reabrir projeto finalizado ou cancelado para edição',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.reopenProject(ctx, params.id),
});
route(projectsRouter, {
  method: 'post',
  path: '/projects/:id/cancel',
  tag,
  summary: 'Cancelar projeto',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.cancelProject(ctx, params.id),
});
route(projectsRouter, {
  method: 'post',
  path: '/projects/:id/duplicate',
  tag,
  summary: 'Duplicar projeto',
  status: 201,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.duplicateProject(ctx, params.id),
});
route(projectsRouter, {
  method: 'delete',
  path: '/projects/:id',
  tag,
  summary: 'Excluir projeto sem versões',
  status: 204,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.deleteProject(ctx, params.id),
});
route(projectsRouter, {
  method: 'get',
  path: '/projects/:id/versions',
  tag,
  summary: 'Versões do projeto',
  params: idParamsSchema,
  handler: async ({ ctx, params }) => ({ data: await service.listVersions(ctx, params.id) }),
});
route(projectsRouter, {
  method: 'get',
  path: '/projects/:id/versions/:versionNumber',
  tag,
  summary: 'Versão com snapshot completo',
  params: idParamsSchema.extend({ versionNumber: z.coerce.number().int().min(1) }),
  handler: ({ ctx, params }) => service.getVersion(ctx, params.id, params.versionNumber),
});
route(projectsRouter, {
  method: 'post',
  path: '/projects/:id/simulate',
  tag,
  summary: 'Simular preço informado manualmente',
  params: idParamsSchema,
  body: priceSimulationSchema,
  handler: ({ ctx, params, body }) => service.simulate(ctx, params.id, body),
});

const fileParams = z.object({ id: z.uuid(), fileId: z.uuid() });
route(projectsRouter, {
  method: 'get',
  path: '/projects/:id/files',
  tag,
  summary: 'Arquivos de impressão do projeto',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.listFiles(ctx, params.id),
});
route(projectsRouter, {
  method: 'post',
  path: '/projects/:id/files',
  tag,
  summary: 'Vincular arquivo de impressão (STL, 3MF, G-code…) ao projeto',
  status: 201,
  params: idParamsSchema,
  body: projectFileSchema,
  handler: ({ ctx, params, body }) => service.addFile(ctx, params.id, body),
});
route(projectsRouter, {
  method: 'put',
  path: '/projects/:id/files/:fileId',
  tag,
  summary: 'Editar arquivo de impressão do projeto',
  params: fileParams,
  body: projectFileSchema,
  handler: ({ ctx, params, body }) => service.updateFile(ctx, params.id, params.fileId, body),
});
route(projectsRouter, {
  method: 'delete',
  path: '/projects/:id/files/:fileId',
  tag,
  summary: 'Remover arquivo de impressão do projeto',
  params: fileParams,
  handler: ({ ctx, params }) => service.removeFile(ctx, params.id, params.fileId),
});
