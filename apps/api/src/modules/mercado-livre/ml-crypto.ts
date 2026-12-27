import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';

/**
 * Tokens are stored encrypted (AES-256-GCM). The key comes from the application secret: when the
 * secret is renewed Mercado Livre revokes the tokens anyway, so nothing else is lost.
 */
const key = () =>
  Buffer.from(hkdfSync('sha256', env.ML_CLIENT_SECRET ?? '', 'filametris', 'ml-tokens', 32));

export function encryptToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

/** Null when the value cannot be read (e.g. the application secret changed). */
export function decryptToken(value: string | null): string | null {
  if (!value) return null;
  try {
    const raw = Buffer.from(value, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
