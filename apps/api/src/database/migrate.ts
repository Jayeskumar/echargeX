import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool, type PoolConfig } from 'pg';
import { pgSslFromEnv } from './ssl';

export const MIGRATIONS_FOLDER = path.resolve(__dirname, 'migrations');

/** Applies all pending SQL migrations (idempotent; tracked in drizzle.__drizzle_migrations). */
export async function runMigrations(databaseUrl: string, opts: { ssl?: PoolConfig['ssl'] } = {}): Promise<void> {
  const pool = new Pool({ connectionString: databaseUrl, max: 1, ssl: opts.ssl ?? pgSslFromEnv() });
  try {
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_FOLDER });
  } finally {
    await pool.end();
  }
}
