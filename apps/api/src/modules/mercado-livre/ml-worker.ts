import { createChannelWorker } from '../stock/channel-worker.js';
import { isMlConfigured } from './mercado-livre.service.js';
import { syncOrganization } from './ml-sync.service.js';

const worker = createChannelWorker({
  connections: 'ml_connections',
  listings: 'ml_listings',
  sync: syncOrganization,
});

export const requestSync = worker.requestSync;

export function startMercadoLivreWorker() {
  if (isMlConfigured()) worker.start();
}
