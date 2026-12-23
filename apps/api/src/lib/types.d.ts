import type { AuthInfo } from './context.js';

declare global {
  namespace Express {
    interface Request {
      auth?: AuthInfo;
      id?: string;
    }
  }
}

export {};
