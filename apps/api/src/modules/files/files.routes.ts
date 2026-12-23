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
const sizeQuery = z.object({ size: z.enum(['full', 'thumb']).default('full') });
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
  summary: 'URL temporária para visualizar ou baixar o arquivo (size=thumb: miniatura da imagem)',
  params: idParamsSchema,
  query: sizeQuery,
  handler: ({ ctx, params, query }) => service.fileUrl(ctx, params.id, query.size),
});

route(filesRouter, {
  method: 'get',
  path: '/files/urls',
  tag,
  summary: 'URLs de vários arquivos de uma vez (ids separados por vírgula)',
  query: sizeQuery.extend({
    ids: z
      .string()
      .transform((v) => v.split(',').filter(Boolean))
      .pipe(z.array(z.uuid()).min(1).max(200)),
  }),
  handler: ({ ctx, query }) => service.fileUrls(ctx, query.ids, query.size),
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
    const { file, thumb } = await service.fileFromToken(params.id, query.token);
    const key = thumb
      ? ((await service.ensureThumbnail(file)) ?? file.storageKey)
      : file.storageKey;
    const stream = await storage().read(key);
    res.setHeader('Content-Type', key === file.storageKey ? file.mimeType : 'image/webp');
    res.setHeader(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
    );
    // A stored file never changes; image links stay the same for the day, so cache them.
    res.setHeader(
      'Cache-Control',
      file.mimeType.startsWith('image/') ? 'private, max-age=86400' : 'private, max-age=60',
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    stream.pipe(res);
  },
});
