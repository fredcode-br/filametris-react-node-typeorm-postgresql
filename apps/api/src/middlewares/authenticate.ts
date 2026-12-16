import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../modules/auth/tokens.js';

/** Reads "Authorization: Bearer <jwt>" and sets req.auth. Routes decide whether auth is required. */
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    const info = verifyAccessToken(header.slice(7));
    if (info) req.auth = info;
  }
  next();
}
