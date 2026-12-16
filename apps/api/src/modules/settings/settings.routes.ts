import { idParamsSchema, pricingProfileSchema, pricingSettingsSchema } from '@filametris/shared';
import { Router } from 'express';
import { route } from '../../lib/http.js';
import * as service from './settings.service.js';

export const settingsRouter = Router();
const tag = 'Configurações';

route(settingsRouter, {
  method: 'get',
  path: '/settings',
  tag,
  summary: 'Parâmetros de cálculo',
  handler: ({ ctx }) => service.getSettings(ctx),
});

route(settingsRouter, {
  method: 'put',
  path: '/settings',
  tag,
  summary: 'Atualizar parâmetros de cálculo',
  body: pricingSettingsSchema,
  roles: ['owner', 'admin'],
  handler: ({ ctx, body }) => service.updateSettings(ctx, body),
});

route(settingsRouter, {
  method: 'get',
  path: '/pricing-profiles',
  tag,
  summary: 'Perfis de venda',
  handler: async ({ ctx }) => ({ data: await service.listProfiles(ctx) }),
});

route(settingsRouter, {
  method: 'post',
  path: '/pricing-profiles',
  tag,
  summary: 'Criar perfil de venda',
  status: 201,
  body: pricingProfileSchema,
  handler: ({ ctx, body }) => service.createProfile(ctx, body),
});

route(settingsRouter, {
  method: 'put',
  path: '/pricing-profiles/:id',
  tag,
  summary: 'Atualizar perfil de venda',
  params: idParamsSchema,
  body: pricingProfileSchema,
  handler: ({ ctx, params, body }) => service.updateProfile(ctx, params.id, body),
});

route(settingsRouter, {
  method: 'delete',
  path: '/pricing-profiles/:id',
  tag,
  summary: 'Excluir perfil de venda (não usado em projetos)',
  params: idParamsSchema,
  status: 204,
  handler: ({ ctx, params }) => service.deleteProfile(ctx, params.id),
});
