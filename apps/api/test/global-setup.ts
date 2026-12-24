import { createSeedDataset } from '@echargex/shared';
import { Client } from 'pg';
import { runMigrations } from '../src/database/migrate';
import { seedFromUrl } from '../src/database/seed';

/** Fresh schema state for every e2e run: migrate, truncate all app tables, load the demo seed. */
export default async function globalSetup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://echargex:echargex@localhost:5432/echargex_test';
  await runMigrations(url);
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const { rows } = await client.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'spatial_ref_sys'`,
    );
    if (rows.length)
      await client.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  } finally {
    await client.end();
  }
  await seedFromUrl(url, createSeedDataset({ seed: 42 }));
}
