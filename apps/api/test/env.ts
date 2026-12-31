import { tmpdir } from 'node:os';
import path from 'node:path';

/** Environment for the integration tests (real PostgreSQL). */
export function applyTestEnv() {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/filametris_test';
  process.env.JWT_ACCESS_SECRET = 'test-secret-test-secret-test-secret-0123';
  process.env.MAIL_TRANSPORT = 'json';
  process.env.STORAGE_DRIVER = 'local';
  process.env.STORAGE_LOCAL_DIR = path.join(tmpdir(), 'filametris-test-uploads');
  process.env.LOG_LEVEL = 'silent';
  // Fake Mercado Livre server started by mercado-livre.test.ts.
  process.env.ML_CLIENT_ID = '123';
  process.env.ML_CLIENT_SECRET = 'test-ml-secret';
  process.env.ML_API_URL = 'http://127.0.0.1:4799';
  // Fake Shopee server started by shopee.test.ts.
  process.env.SHOPEE_PARTNER_ID = '2001';
  process.env.SHOPEE_PARTNER_KEY = 'test-shopee-key';
  process.env.SHOPEE_API_URL = 'http://127.0.0.1:4798';
}
