/**
 * `npm run db:seed` (dev, via tsx) / `node dist/cli/seed.js` (production image, demo environments only).
 * Loads the shared demo dataset (vendors, stations, reviews, demo accounts — password Demo@1234).
 */
import { loadDotEnv } from './env';
import { createSeedDataset } from '@echargex/shared';
import { seedFromUrl } from '../database/seed';

async function main(): Promise<void> {
  loadDotEnv();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Refusing to seed demo data in production (set ALLOW_DEMO_SEED=true to override)');
  }
  const started = Date.now();
  const summary = await seedFromUrl(url, createSeedDataset({ seed: 42 }), {
    timeZone: process.env.DEFAULT_STATION_TIMEZONE,
  });
  console.log(`✔ seed applied in ${Date.now() - started} ms`, summary);
}

main().catch((err: unknown) => {
  console.error('✖ seed failed', err);
  process.exit(1);
});
