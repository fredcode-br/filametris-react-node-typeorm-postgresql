import { rm } from 'node:fs/promises';
import { applyTestEnv } from './env.js';

/** Recreates the test database schema and runs all migrations once per test run. */
export default async function setup() {
  applyTestEnv();
  await rm(process.env.STORAGE_LOCAL_DIR!, { recursive: true, force: true });
  const { dataSource } = await import('../src/database/data-source.js');
  await dataSource.initialize();
  await dataSource.query('DROP SCHEMA IF EXISTS public CASCADE');
  await dataSource.query('CREATE SCHEMA public');
  await dataSource.runMigrations({ transaction: 'each' });
  await dataSource.destroy();
}
