import { env } from '../../config/env.js';
import { createTokenCrypto } from '../../lib/token-crypto.js';

/**
 * Unlike Mercado Livre, the key does not come from the application key: Shopee makes the partner
 * key expire every 180 days, and renewing it does not end the shop's authorization.
 */
export const { encryptToken, decryptToken } = createTokenCrypto(
  () => env.JWT_ACCESS_SECRET,
  'shopee-tokens',
);
