import { applyTestEnv } from './env.js';

/** Recreates the test database schema and runs all migrations once per test run. */
export default async function setup() {
  applyTestEnv();
  const { dataSource } = await import('../src/database/data-source.js');
  await dataSource.initialize();
  await dataSource.query('DROP SCHEMA IF EXISTS public CASCADE');
  await dataSource.query('CREATE SCHEMA public');
  await dataSource.runMigrations({ transaction: 'each' });
  await dataSource.destroy();
}
