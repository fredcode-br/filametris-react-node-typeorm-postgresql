import {
  booleanish,
  expenseCategorySchema,
  expenseListQuerySchema,
  expenseRecurrenceSchema,
  expenseSchema,
  idParamsSchema,
  markExpensePaidSchema,
} from '@filametris/shared';
import { Router } from 'express';
import { z } from 'zod';
import { archiveRoutes } from '../../lib/crud-routes.js';
import { route } from '../../lib/http.js';
import * as service from './expenses.service.js';

export const expensesRouter = Router();
const tag = 'Despesas';

// Categories
route(expensesRouter, {
  method: 'get',
  path: '/expense-categories',
  tag,
  summary: 'Categorias com subcategorias',
  query: z.object({ archived: booleanish().optional() }),
  handler: async ({ ctx, query }) => ({
    data: await service.listCategories(ctx, query.archived === true),
  }),
});
route(expensesRouter, {
  method: 'post',
  path: '/expense-categories',
  tag,
  summary: 'Criar categoria ou subcategoria',
  status: 201,
  body: expenseCategorySchema,
  handler: ({ ctx, body }) => service.createCategory(ctx, body),
});
route(expensesRouter, {
  method: 'put',
  path: '/expense-categories/:id',
  tag,
  summary: 'Editar categoria',
  params: idParamsSchema,
  body: expenseCategorySchema,
  handler: ({ ctx, params, body }) => service.updateCategory(ctx, params.id, body),
});
archiveRoutes(expensesRouter, '/expense-categories', tag, 'categoria', service.setCategoryArchived);

// Recurrences
route(expensesRouter, {
  method: 'get',
  path: '/expense-recurrences',
  tag,
  summary: 'Despesas recorrentes',
  handler: async ({ ctx }) => ({ data: await service.listRecurrences(ctx) }),
});
route(expensesRouter, {
  method: 'post',
  path: '/expense-recurrences',
  tag,
  summary: 'Criar despesa recorrente (gera as ocorrências futuras)',
  status: 201,
  body: expenseRecurrenceSchema,
  handler: ({ ctx, body }) => service.createRecurrence(ctx, body),
});
route(expensesRouter, {
  method: 'put',
  path: '/expense-recurrences/:id',
  tag,
  summary: 'Alterar recorrência (afeta só ocorrências futuras não pagas)',
  params: idParamsSchema,
  body: expenseRecurrenceSchema,
  handler: ({ ctx, params, body }) => service.updateRecurrence(ctx, params.id, body),
});
route(expensesRouter, {
  method: 'delete',
  path: '/expense-recurrences/:id',
  tag,
  summary: 'Encerrar recorrência (remove ocorrências futuras não pagas)',
  status: 204,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.deleteRecurrence(ctx, params.id),
});

// Expenses
route(expensesRouter, {
  method: 'get',
  path: '/expenses',
  tag,
  summary: 'Listar despesas com filtros e totais',
  query: expenseListQuerySchema,
  handler: ({ ctx, query }) => service.listExpenses(ctx, query),
});
route(expensesRouter, {
  method: 'get',
  path: '/expenses/export.csv',
  tag,
  summary: 'Exportar despesas filtradas em CSV',
  query: expenseListQuerySchema,
  raw: true,
  handler: async ({ ctx, query, res }) => {
    const csv = await service.exportExpensesCsv(ctx, query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="despesas-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    res.send(csv);
  },
});
route(expensesRouter, {
  method: 'get',
  path: '/expenses/:id',
  tag,
  summary: 'Detalhe da despesa',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.getExpense(ctx, params.id),
});
route(expensesRouter, {
  method: 'post',
  path: '/expenses',
  tag,
  summary: 'Cadastrar despesa',
  status: 201,
  body: expenseSchema,
  handler: ({ ctx, body }) => service.createExpense(ctx, body),
});
route(expensesRouter, {
  method: 'put',
  path: '/expenses/:id',
  tag,
  summary: 'Editar despesa',
  params: idParamsSchema,
  body: expenseSchema,
  handler: ({ ctx, params, body }) => service.updateExpense(ctx, params.id, body),
});
route(expensesRouter, {
  method: 'post',
  path: '/expenses/:id/pay',
  tag,
  summary: 'Marcar como paga',
  params: idParamsSchema,
  body: markExpensePaidSchema,
  handler: ({ ctx, params, body }) => service.markPaid(ctx, params.id, body),
});
route(expensesRouter, {
  method: 'post',
  path: '/expenses/:id/cancel',
  tag,
  summary: 'Cancelar despesa',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.setStatus(ctx, params.id, 'cancelled'),
});
route(expensesRouter, {
  method: 'post',
  path: '/expenses/:id/reopen',
  tag,
  summary: 'Reabrir despesa (volta a pendente)',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.setStatus(ctx, params.id, 'pending'),
});
route(expensesRouter, {
  method: 'delete',
  path: '/expenses/:id',
  tag,
  summary: 'Excluir despesa (exclusão lógica; pagas só podem ser canceladas)',
  status: 204,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.deleteExpense(ctx, params.id),
});
