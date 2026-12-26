import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { openApiDocument } from './lib/openapi.js';
import { inlineScriptHashes, readIndexHtml, serveWebApp } from './lib/web-app.js';
import { authenticate } from './middlewares/authenticate.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { buildApiRouter } from './routes.js';

export function createApp(webDistDir = env.WEB_DIST_DIR): Express {
  const app = express();
  const indexHtml = webDistDir ? readIndexHtml(webDistDir) : null;
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = (req.headers['x-request-id'] as string | undefined) ?? randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      contentSecurityPolicy: {
        directives: {
          scriptSrc: ["'self'", ...(indexHtml ? inlineScriptHashes(indexHtml) : [])],
        },
      },
    }),
  );
  app.use(
    cors({
      origin: env.CORS_ORIGINS.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(authenticate);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const api = buildApiRouter();
  app.use('/api/v1', api);

  app.get('/api/docs.json', (_req, res) => {
    res.json(openApiDocument());
  });
  app.use(
    '/api/docs',
    swaggerUi.serve,
    (req: express.Request, res: express.Response, next: express.NextFunction) =>
      swaggerUi.setup(openApiDocument(), { customSiteTitle: 'Filametris API' })(req, res, next),
  );

  if (webDistDir && indexHtml) serveWebApp(app, webDistDir, indexHtml);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
