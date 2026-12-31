import { createChannelWorker } from '../stock/channel-worker.js';
import { isShopeeConfigured } from './shopee.service.js';
import { syncOrganization } from './shopee-sync.service.js';

const worker = createChannelWorker({
  connections: 'shopee_connections',
  listings: 'shopee_listings',
  sync: syncOrganization,
});

export const requestSync = worker.requestSync;

export function startShopeeWorker() {
  if (isShopeeConfigured()) worker.start();
}
