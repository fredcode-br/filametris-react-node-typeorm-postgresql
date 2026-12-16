import { tmpdir } from 'node:os';
import { FILE_LIMITS, idParamsSchema, uploadQuerySchema } from '@filametris/shared';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { route } from '../../lib/http.js';
import * as service from './files.service.js';
import { storage } from './storage.js';

const upload = multer({ dest: tmpdir(), limits: { fileSize: FILE_LIMITS.product_file, files: 1 } });

export const filesRouter = Router();
const tag = 'Arquivos';

route(filesRouter, {
  method: 'post',
  path: '/files',
  tag,
  summary:
    'Enviar arquivo (multipart, campo "file"). purpose: receipt, product_image ou product_file',
  status: 201,
  query: uploadQuerySchema,
  middlewares: [upload.single('file')],
  handler: ({ ctx, req, query }) => service.uploadFile(ctx, query.purpose, req.file),
});

route(filesRouter, {
  method: 'get',
  path: '/files/:id/url',
  tag,
  summary: 'URL temporária para visualizar ou baixar o arquivo',
  params: idParamsSchema,
  handler: ({ ctx, params }) => service.fileUrl(ctx, params.id),
});

route(filesRouter, {
  method: 'get',
  path: '/files/:id/raw',
  tag,
  summary: 'Download por link assinado (armazenamento local)',
  auth: false,
  raw: true,
  params: idParamsSchema,
  query: z.object({ token: z.string().min(10) }),
  handler: async ({ res, params, query }) => {
    const file = await service.fileFromToken(params.id, query.token);
    const stream = await storage().read(file.storageKey);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
    );
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    stream.pipe(res);
  },
});
