import { dataSource } from '../../database/data-source.js';
import { logger } from '../../lib/logger.js';
import { onStockChanged } from '../stock/stock-events.js';
import { isMlConfigured } from './mercado-livre.service.js';
import { MlConnection } from './ml-connection.entity.js';
import { syncOrganization } from './ml-sync.service.js';

const TICK_MS = 30_000;
/** Sales are read at least this often, even if a notification is lost. */
const POLL_MINUTES = 5;
/** Groups changes made together and limits how often notifications can start a round. */
const DEBOUNCE_MS = 3_000;

const scheduled = new Map<string, NodeJS.Timeout>();
let started = false;

/** Runs a round for the organization in a few seconds (repeated requests are grouped). */
export function requestSync(organizationId: string) {
  if (!started || scheduled.has(organizationId)) return;
  scheduled.set(
    organizationId,
    setTimeout(() => {
      scheduled.delete(organizationId);
      void syncOrganization(organizationId);
    }, DEBOUNCE_MS),
  );
}

/** Organizations with listings to update or with sales not read recently. */
async function tick() {
  const rows = await dataSource
    .getRepository(MlConnection)
    .createQueryBuilder('c')
    .select('c.organizationId', 'organizationId')
    .where(`c.status = 'active' AND c.syncEnabled = true`)
    .andWhere(
      `(c.lastSyncAt IS NULL OR c.lastSyncAt < now() - interval '${POLL_MINUTES} minutes' OR EXISTS (
        SELECT 1 FROM "ml_listings" l WHERE l."organization_id" = c."organization_id"
        AND l."push_pending" AND l."product_id" IS NOT NULL
        AND (l."next_attempt_at" IS NULL OR l."next_attempt_at" <= now())))`,
    )
    .getRawMany<{ organizationId: string }>();
  for (const r of rows) requestSync(r.organizationId);
}

export function startMercadoLivreWorker() {
  if (!isMlConfigured()) return;
  started = true;
  onStockChanged(requestSync);
  const run = () =>
    void tick().catch((err) => logger.error({ err }, 'Falha no ciclo de sincronização'));
  setInterval(run, TICK_MS).unref();
  run();
}
