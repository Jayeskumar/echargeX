/**
 * `npm run db:bootstrap` (dev, via tsx) / `node dist/cli/bootstrap.js` (production image: pre-deploy or
 * start command). Idempotent:
 *   1. applies pending migrations;
 *   2. loads the demo dataset ONLY when the database has no users yet (fresh database).
 * Set BOOTSTRAP_SEED=false to never seed (e.g. a real production database). Honours DATABASE_SSL /
 * DATABASE_SSL_REJECT_UNAUTHORIZED for managed PostgreSQL (Render, Neon, …).
 */
import { loadDotEnv } from './env';
import { createSeedDataset } from '@echargex/shared';
import { Client } from 'pg';
import { runMigrations } from '../database/migrate';
import { seedFromUrl } from '../database/seed';
import { pgSslFromEnv } from '../database/ssl';

async function countUsers(url: string): Promise<number> {
  const client = new Client({ connectionString: url, ssl: pgSslFromEnv() });
  await client.connect();
  try {
    const { rows } = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM users');
    return rows[0]?.n ?? 0;
  } finally {
    await client.end();
  }
}

async function main(): Promise<void> {
  loadDotEnv();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  const started = Date.now();
  await runMigrations(url);
  console.log(`✔ migrations applied in ${Date.now() - started} ms`);

  if (['false', '0', 'no'].includes((process.env.BOOTSTRAP_SEED ?? '').toLowerCase())) {
    console.log('↷ BOOTSTRAP_SEED=false — skipping demo seed');
    return;
  }
  const users = await countUsers(url);
  if (users > 0) {
    console.log(`↷ database already has ${users} users — skipping demo seed`);
    return;
  }
  const seeded = Date.now();
  const summary = await seedFromUrl(url, createSeedDataset({ seed: 42 }), {
    timeZone: process.env.DEFAULT_STATION_TIMEZONE,
  });
  console.log(`✔ empty database seeded with demo data in ${Date.now() - seeded} ms`, summary);
}

main().catch((err: unknown) => {
  console.error('✖ bootstrap failed', err);
  process.exit(1);
});
