/** `npm run db:reset` helper: drops all eChargeX tables/types (NOT extensions). Refuses in production. */
import { loadDotEnv } from './env';
import { Client } from 'pg';

async function main(): Promise<void> {
  loadDotEnv();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to reset a production database');
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(`
      DO $$ DECLARE r record; BEGIN
        FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'spatial_ref_sys' LOOP
          EXECUTE format('DROP TABLE IF EXISTS public.%I CASCADE', r.tablename);
        END LOOP;
        FOR r IN SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
                 WHERE n.nspname = 'public' AND t.typtype = 'e' LOOP
          EXECUTE format('DROP TYPE IF EXISTS public.%I CASCADE', r.typname);
        END LOOP;
      END $$;
      DROP SCHEMA IF EXISTS drizzle CASCADE;
      DROP FUNCTION IF EXISTS ecx_is_open(jsonb, text, timestamptz);
      DROP FUNCTION IF EXISTS ecx_hhmm_to_minutes(text);`);
    console.log('✔ database reset');
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  console.error('✖ reset failed', err);
  process.exit(1);
});
