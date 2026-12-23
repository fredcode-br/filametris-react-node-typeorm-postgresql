import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { env } from '../config/env.js';
import { registry } from './http.js';

let cached: ReturnType<OpenApiGeneratorV31['generateDocument']> | null = null;

export function openApiDocument() {
  if (!cached) {
    cached = new OpenApiGeneratorV31(registry.definitions).generateDocument({
      openapi: '3.1.0',
      info: {
        title: 'Filametris API',
        version: '1.0.0',
        description:
          'API REST do Filametris — Gestão inteligente para impressão 3D. Valores decimais trafegam como string. ' +
          'Erros seguem o formato { error: { code, message, details } }.',
      },
      servers: [{ url: env.API_PUBLIC_URL }],
    });
  }
  return cached;
}
