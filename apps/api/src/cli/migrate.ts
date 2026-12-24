/**
 * `npm run db:migrate` (dev, via tsx) / `node dist/cli/migrate.js` (production image).
 * Applies pending migrations to DATABASE_URL.
 */
import { loadDotEnv } from './env';
import { runMigrations } from '../database/migrate';

async function main(): Promise<void> {
  loadDotEnv();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  const started = Date.now();
  await runMigrations(url, { ssl: process.env.DATABASE_SSL === 'true' });
  console.log(`✔ migrations applied in ${Date.now() - started} ms`);
}

main().catch((err: unknown) => {
  console.error('✖ migration failed', err);
  process.exit(1);
});
