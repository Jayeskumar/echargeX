import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema.ts',
  out: './src/database/migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://echargex:echargex@localhost:5432/echargex',
  },
  // PostGIS owns these; never let drizzle-kit diff them.
  extensionsFilters: ['postgis'],
  strict: true,
  verbose: true,
});
