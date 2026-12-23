import { afterAll, beforeAll } from 'vitest';
import { applyTestEnv } from './env.js';

applyTestEnv();

const { dataSource } = await import('../src/database/data-source.js');

beforeAll(async () => {
  if (!dataSource.isInitialized) await dataSource.initialize();
});

afterAll(async () => {
  if (dataSource.isInitialized) await dataSource.destroy();
});
