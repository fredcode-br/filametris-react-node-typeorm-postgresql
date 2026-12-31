import { env } from './config/env.js';
import { dataSource } from './database/data-source.js';
import { createApp } from './app.js';
import { RequestContext } from './lib/context.js';
import { logger } from './lib/logger.js';
import { organizeAllFiles } from './modules/files/file-folders.js';
import { startMercadoLivreWorker } from './modules/mercado-livre/ml-worker.js';
import { startShopeeWorker } from './modules/shopee/shopee-worker.js';
import { warmThumbnails } from './modules/files/files.service.js';

const SYSTEM_USER = '00000000-0000-0000-0000-000000000000';

async function main() {
  await dataSource.initialize();
  if (env.DATABASE_RUN_MIGRATIONS) {
    const ran = await dataSource.runMigrations({ transaction: 'each' });
    if (ran.length) logger.info({ migrations: ran.map((m) => m.name) }, 'Migrations executadas');
  }
  // Moves files uploaded before the folder layout existed (idempotent, runs in background).
  void organizeAllFiles(
    (organizationId) =>
      new RequestContext(
        { userId: SYSTEM_USER, organizationId, role: 'system', timezone: 'UTC' },
        dataSource.manager,
      ),
  )
    .then(async (r) => {
      if (r.products || r.receipts) logger.info(r, 'Arquivos organizados em pastas');
      // Thumbnails of existing product images, so lists open fast.
      const made = await warmThumbnails();
      if (made) logger.info({ made }, 'Miniaturas de imagens prontas');
    })
    .catch((err) => logger.error({ err }, 'Falha ao organizar arquivos'));
  startMercadoLivreWorker();
  startShopeeWorker();
  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`Filametris API em http://localhost:${env.PORT} (docs em /api/docs)`);
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Encerrando');
    server.close();
    await dataSource.destroy();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Falha ao iniciar a API');
  process.exit(1);
});
