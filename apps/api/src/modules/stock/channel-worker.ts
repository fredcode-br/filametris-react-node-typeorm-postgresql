import { dataSource } from '../../database/data-source.js';
import { logger } from '../../lib/logger.js';
import { onStockChanged } from './stock-events.js';

const TICK_MS = 30_000;
/** Sales are read at least this often, even if a notification is lost. */
const POLL_MINUTES = 5;
/** Groups changes made together and limits how often notifications can start a round. */
const DEBOUNCE_MS = 3_000;

interface Channel {
  /** Tables of the sales channel. Fixed names from the code, never user input. */
  connections: 'ml_connections' | 'shopee_connections';
  listings: 'ml_listings' | 'shopee_listings';
  sync: (organizationId: string) => Promise<void>;
}

/** Keeps the listings of one sales channel (Mercado Livre, Shopee) up to date in the background. */
export function createChannelWorker({ connections, listings, sync }: Channel) {
  const scheduled = new Map<string, NodeJS.Timeout>();
  let started = false;

  /** Runs a round for the organization in a few seconds (repeated requests are grouped). */
  function requestSync(organizationId: string) {
    if (!started || scheduled.has(organizationId)) return;
    scheduled.set(
      organizationId,
      setTimeout(() => {
        scheduled.delete(organizationId);
        void sync(organizationId);
      }, DEBOUNCE_MS),
    );
  }

  /** Organizations with listings to update or with sales not read recently. */
  async function tick() {
    const rows: { organization_id: string }[] = await dataSource.query(
      `SELECT c."organization_id" FROM "${connections}" c
       WHERE c."status" = 'active' AND c."sync_enabled"
       AND (c."last_sync_at" IS NULL OR c."last_sync_at" < now() - interval '${POLL_MINUTES} minutes'
         OR EXISTS (
           SELECT 1 FROM "${listings}" l WHERE l."organization_id" = c."organization_id"
           AND l."push_pending" AND l."product_id" IS NOT NULL
           AND (l."next_attempt_at" IS NULL OR l."next_attempt_at" <= now())))`,
    );
    for (const r of rows) requestSync(r.organization_id);
  }

  function start() {
    started = true;
    onStockChanged(requestSync);
    const run = () =>
      void tick().catch((err) =>
        logger.error({ err, connections }, 'Falha no ciclo de sincronização'),
      );
    setInterval(run, TICK_MS).unref();
    run();
  }

  return { requestSync, start };
}
