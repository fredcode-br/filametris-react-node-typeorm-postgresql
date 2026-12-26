import type { Request } from 'express';
import { env } from '../config/env.js';

/**
 * Client address. CLIENT_IP_HEADER is for hosts whose edge always overwrites a header with the
 * real address and has a variable number of proxies (Railway: x-real-ip).
 */
export function clientIp(req: Request): string | null {
  const fromHeader = env.CLIENT_IP_HEADER ? req.get(env.CLIENT_IP_HEADER)?.trim() : undefined;
  return fromHeader || (req.ip ?? null);
}
