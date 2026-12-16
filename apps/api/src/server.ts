import { env } from './config/env.js';
import { dataSource } from './database/data-source.js';
import { createApp } from './app.js';
import { logger } from './lib/logger.js';

async function main() {
  await dataSource.initialize();
  if (env.DATABASE_RUN_MIGRATIONS) {
    const ran = await dataSource.runMigrations({ transaction: 'each' });
    if (ran.length) logger.info({ migrations: ran.map((m) => m.name) }, 'Migrations executadas');
  }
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
