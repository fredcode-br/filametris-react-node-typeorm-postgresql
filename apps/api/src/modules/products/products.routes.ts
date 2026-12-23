import {
  booleanish,
  idParamsSchema,
  productCategorySchema,
  productColorSchema,
  productFileSchema,
  productImagesSchema,
  productListQuerySchema,
  productSchema,
} from '@filametris/shared';
import { Router } from 'express';
import { z } from 'zod';
import { archiveRoutes } from '../../lib/crud-routes.js';
import { route } from '../../lib/http.js';
import * as service from './products.service.js';

export const productsRouter = Router();
const tag = 'Produtos';
const fileParams = idParamsSchema.extend({ fileId: z.uuid() });

route(productsRouter, {
  method: 'get',
  path: '/product-categories',
  tag,
  summary: 'Categorias de produtos com subcategorias',
  query: z.object({ archived: booleanish().optional() }),
  handler: async ({ ctx, query }) => ({
    data: await service.listCategories(ctx, query.archived === true),
  }),
});
route(productsRouter, {
  method: 'post',
  path: '/product-categories',
  tag,
  summary: 'Criar categoria ou subcategoria de produto',
  status: 201,
  body: productCategorySchema,
  handler: ({ ctx, body }) => service.createCategory(ctx, body),
});
route(productsRouter, {
  method: 'put',
  path: '/product-categories/:id',
  tag,
  summary: 'Editar categoria de produto',
  params: idParamsSchema,
  body: productCategorySchema,
  handler: ({ ctx, params, body }) => service.updateCategory(ctx, params.id, body),
});
archiveRoutes(productsRouter, '/product-categories', tag, 'categoria', service.setCategoryArchived);

route(productsRouter, {
  method: 'get',
  path: '/product-colors',
  tag,
  summary: 'Cores de produtos (o código de 3 letras vai no fim do SKU)',
  query: z.object({ archived: booleanish().optional() }),
  handler: async ({ ctx, query }) => ({
    data: await service.listColors(ctx, query.archived === true),
  }),
});
route(productsRouter, {
  method: 'post',
  path: '/product-colors',
  tag,
  summary: 'Criar cor de produto',
  status: 201,
  body: productColorSchema,
  handler: ({ ctx, body }) => service.createColor(ctx, body),
});
route(productsRouter, {
  method: 'put',
  path: '/product-colors/:id',
  tag,
  summary: 'Editar cor de produto',
  params: idParamsSchema,
  body: productColorSchema,
  handler: ({ ctx, params, body }) => service.updateColor(ctx, params.id, body),
});
archiveRoutes(productsRouter, '/product-colors', tag, 'cor', service.setColorArchived);

route(productsRouter, {
  method: 'get',
  path: '/products',
  tag,
  summary: 'Listar produtos',
  query: productListQuerySchema,
  handler: ({ ctx, query }) => service.listProducts(ctx, query),
});
route(productsRouter, {
  method: 'get',
  path: '/products/:id',
  tag,
  summary: 'Detalhe do produto (imagens, arquivos, componentes)',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.getProduct(ctx, params.id),
});
route(productsRouter, {
  method: 'post',
  path: '/products',
  tag,
  summary: 'Cadastrar produto',
  status: 201,
  body: productSchema,
  handler: ({ ctx, body }) => service.createProduct(ctx, body),
});
route(productsRouter, {
  method: 'put',
  path: '/products/:id',
  tag,
  summary: 'Editar produto',
  params: idParamsSchema,
  body: productSchema,
  handler: ({ ctx, params, body }) => service.updateProduct(ctx, params.id, body),
});
route(productsRouter, {
  method: 'post',
  path: '/products/:id/duplicate',
  tag,
  summary: 'Duplicar produto',
  status: 201,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.duplicateProduct(ctx, params.id),
});
route(productsRouter, {
  method: 'delete',
  path: '/products/:id',
  tag,
  summary: 'Excluir produto sem projetos',
  status: 204,
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.deleteProduct(ctx, params.id),
});
archiveRoutes(productsRouter, '/products', tag, 'produto', service.setProductArchived);

route(productsRouter, {
  method: 'put',
  path: '/products/:id/images',
  tag,
  summary: 'Definir imagem principal e imagens adicionais',
  params: idParamsSchema,
  body: productImagesSchema,
  handler: ({ ctx, params, body }) => service.setImages(ctx, params.id, body),
});
route(productsRouter, {
  method: 'post',
  path: '/products/:id/files',
  tag,
  summary: 'Vincular arquivo de impressão',
  status: 201,
  params: idParamsSchema,
  body: productFileSchema,
  handler: ({ ctx, params, body }) => service.addFile(ctx, params.id, body),
});
route(productsRouter, {
  method: 'put',
  path: '/products/:id/files/:fileId',
  tag,
  summary: 'Editar arquivo de impressão',
  params: fileParams,
  body: productFileSchema,
  handler: ({ ctx, params, body }) => service.updateFile(ctx, params.id, params.fileId, body),
});
route(productsRouter, {
  method: 'delete',
  path: '/products/:id/files/:fileId',
  tag,
  summary: 'Remover arquivo de impressão',
  params: fileParams,
  handler: ({ ctx, params }) => service.removeFile(ctx, params.id, params.fileId),
});
route(productsRouter, {
  method: 'get',
  path: '/products/:id/projects',
  tag,
  summary: 'Projetos vinculados',
  params: idParamsSchema,
  handler: async ({ ctx, params }) => ({ data: await service.linkedProjects(ctx, params.id) }),
});
route(productsRouter, {
  method: 'get',
  path: '/products/:id/history',
  tag,
  summary: 'Histórico de custos e preços sugeridos',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.productHistory(ctx, params.id),
});
