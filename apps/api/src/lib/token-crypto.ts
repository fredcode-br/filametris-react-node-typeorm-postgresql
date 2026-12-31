import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/** Encrypts the tokens of an integration before they are stored (AES-256-GCM). */
export function createTokenCrypto(secret: () => string, purpose: string) {
  // 'filametris' (the former product name) must stay: changing it makes stored tokens unreadable.
  const key = () => Buffer.from(hkdfSync('sha256', secret(), 'filametris', purpose, 32));
  return {
    encryptToken(token: string): string {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key(), iv);
      const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
    },
    /** Null when the value cannot be read (e.g. the secret changed). */
    decryptToken(value: string | null): string | null {
      if (!value) return null;
      try {
        const raw = Buffer.from(value, 'base64');
        const decipher = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
        decipher.setAuthTag(raw.subarray(12, 28));
        return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString(
          'utf8',
        );
      } catch {
        return null;
      }
    },
  };
}
