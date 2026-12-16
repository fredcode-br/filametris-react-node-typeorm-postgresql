import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import type { AuthInfo } from '../../lib/context.js';

interface AccessClaims {
  sub: string;
  org: string;
  role: string;
  tz: string;
}

export function signAccessToken(info: AuthInfo): string {
  const claims: AccessClaims = {
    sub: info.userId,
    org: info.organizationId,
    role: info.role,
    tz: info.timezone,
  };
  return jwt.sign(claims, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_ACCESS_TTL_SECONDS,
    issuer: 'filametris',
    audience: 'filametris-web',
  });
}

export function verifyAccessToken(token: string): AuthInfo | null {
  try {
    const claims = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: 'filametris',
      audience: 'filametris-web',
    }) as AccessClaims;
    if (!claims.sub || !claims.org) return null;
    return {
      userId: claims.sub,
      organizationId: claims.org,
      role: claims.role,
      timezone: claims.tz,
    };
  } catch {
    return null;
  }
}

/** Opaque random token (sent once to the client) and its SHA-256 (stored). */
export function generateOpaqueToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
