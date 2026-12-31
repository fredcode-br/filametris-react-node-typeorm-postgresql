import { env } from '../../config/env.js';
import { createTokenCrypto } from '../../lib/token-crypto.js';

/**
 * The key comes from the application secret: when the secret is renewed Mercado Livre revokes the
 * tokens anyway, so nothing else is lost.
 */
export const { encryptToken, decryptToken } = createTokenCrypto(
  () => env.ML_CLIENT_SECRET ?? '',
  'ml-tokens',
);
