import { dashboardQuerySchema } from '@filametris/shared';
import { Router } from 'express';
import { route } from '../../lib/http.js';
import { getDashboard } from './dashboard.service.js';

export const dashboardRouter = Router();

route(dashboardRouter, {
  method: 'get',
  path: '/dashboard',
  tag: 'Dashboard',
  summary:
    'Indicadores, gráficos e listas do período (despesas reais separadas de estimativas de projetos)',
  query: dashboardQuerySchema,
  handler: ({ ctx, query }) => getDashboard(ctx, query),
});
