-- Hand-written migration: PostgreSQL extensions required by the schema.
-- postgis  → geography column + GiST index for radius search (ST_DWithin / ST_Distance)
-- pg_trgm  → trigram GIN indexes for ILIKE free-text search on station / vendor names & cities
-- citext   → case-insensitive unique e-mail addresses
-- NOTE: postgis is not a "trusted" extension; in managed environments it must be pre-created by a
-- superuser (the postgis/postgis Docker image does this automatically). IF NOT EXISTS makes this a no-op then.
CREATE EXTENSION IF NOT EXISTS postgis;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS citext;
