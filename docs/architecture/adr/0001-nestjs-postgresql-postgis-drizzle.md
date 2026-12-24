# API-ADR 0001 — NestJS 11 + PostgreSQL 16/PostGIS + Drizzle ORM

* **Status:** Accepted (2026-12) · **Owner:** API workstream · **Refines:** platform [ADR-004](../decisions.md#adr-004--nestjs--postgresqlpostgis--drizzle-orm-prisma-rejected)
* **Scope:** internals of `apps/api` — framework, database, data access, migrations and the conventions that follow from them.

## Context

The API serves three audiences with different load profiles: drivers (read-heavy geo search, p95 < 300 ms),
vendors (CRUD on stations, low volume, strict authorisation) and CPMS integrations (bursty, idempotent
status writes, up to 600 req/min per key). Requirements that shaped the choice:

1. **Geo radius search with rich filters** — distance, connector type/power/availability on the *same*
   connector, opening hours evaluated in the station's time zone, amenities, rating, free text — in one round-trip.
2. **Relational integrity** — vendors → stations → connectors → status events, reviews (one per user per
   station), favourites, API keys, audit log; transactional rating aggregates.
3. **One domain contract** with the mobile app (`@echargex/shared`), checked at compile time, without codegen.
4. **Enterprise conventions** — modular structure, DI, guards, validation, OpenAPI, health checks, structured
   logging, graceful shutdown — that new engineers recognise.
5. **Hermetic builds** — sandboxed CI, slim multi-arch containers, no platform-specific binary engines.

## Decision

* **NestJS 11 on Express 5, Node 22, CommonJS.** NestJS 12 is ESM-only; we stay on 11 (LTS, mature ecosystem:
  `@nestjs/swagger`, `@nestjs/throttler`, `@nestjs/terminus`, `nestjs-pino`) and revisit when the ecosystem settles.
* **PostgreSQL 16 + PostGIS 3** as the single system of record:
  * `stations.geog geography(Point,4326)` is a **generated column** from `lat`/`lng` with a **GiST** index —
    `ST_DWithin` for the radius (index-assisted, metres on the spheroid) and `ST_Distance` for ordering.
  * `pg_trgm` GIN indexes for name/city text search; `citext` for case-insensitive unique e-mails;
    GIN on `amenities amenity[]`; partial unique index for "one primary vehicle per user".
  * Opening hours are evaluated **in SQL** by `ecx_is_open(jsonb, tz, timestamptz)`, a faithful mirror of the
    shared `isOpenAt()` (overnight periods, `24:00`), parity-tested in e2e.
  * Postgres enums are generated from the shared `const` arrays, so DB, API and app share one vocabulary.
* **Drizzle ORM 0.45 (node-postgres driver)** for typed queries and schema-as-code, dropping to typed `sql```
  fragments for PostGIS, lateral aggregates and window counts. No query engine binary, no codegen.
* **SQL-first migrations** (`drizzle-kit generate` → reviewed SQL in `src/database/migrations`), plus hand-written
  migrations for extensions and SQL functions. Applied by `node dist/cli/migrate.js` as a separate release step
  (never on app boot), so multiple replicas never race on DDL.
* **DTOs implement the shared domain interfaces** (`class StationDto implements Station`): class-validator for input
  validation (`whitelist` + `forbidNonWhitelisted`, dot-path field errors) and explicit `@ApiProperty` metadata
  for OpenAPI (no compiler plugin, so the document is identical across build tools).
* **Repositories per aggregate** (Drizzle queries), **services** for domain rules and transactions, thin controllers.
  Every write path that changes ratings or status runs in one transaction and appends audit/status events.

## Alternatives considered

| Option | Why not (for v1.0) |
|---|---|
| **Prisma** | Platform-specific query-engine binaries complicate sandboxed CI and slim/multi-arch images; PostGIS types need raw SQL anyway; generated client duplicates the shared contract. |
| **TypeORM** | Decorator-heavy entities, weaker inference, historically fragile migrations. |
| **Kysely / raw `pg`** | Excellent typed SQL, but no schema-as-code/migration generator; more hand-written plumbing. |
| **Fastify adapter** | Faster raw throughput, but the bottleneck is the database; Express keeps middleware (helmet, compression) and team familiarity. Switchable later behind Nest. |
| **MongoDB (2dsphere)** | Weaker relational integrity/transactions for vendor → station → connector → review. |
| **Elasticsearch/OpenSearch for search** | Strong geo + relevance, but a second store to keep consistent with live connector status — premature at current scale. |
| **NestJS 12 (ESM)** | ESM-only; parts of the tooling (jest/ts-jest, some Nest plugins) still need workarounds. |

## Consequences

**Positive**
* One SQL statement answers a search page (filters, distance, availability-aware power/price aggregates and the
  total via `count(*) over ()`); performance is governed by well-understood indexes and `EXPLAIN`.
* Compile-time alignment with the mobile app: changing `domain.ts` breaks the API build where DTOs drift.
* Hermetic builds: only pure-JS dependencies plus `@node-rs/argon2` prebuilt N-API binaries (multi-arch).
* Familiar enterprise structure; OpenAPI generated from the code and exported to `docs/api/openapi.json`.

**Negative / risks**
* Drizzle is younger than Prisma/TypeORM; drizzle-kit quotes custom types (`geography`, `citext`) in generated SQL,
  so generated migrations are reviewed and post-processed (documented in the migration header).
* PostGIS must be available on the managed database (RDS/Cloud SQL/Azure all provide it).
* `class-validator` + explicit Swagger decorators are verbose; DTOs must be kept in step with `domain.ts`
  (mitigated by `implements` and contract e2e tests).
* Opening-hours logic exists twice (TypeScript and SQL) — mitigated by the parity test.

## Revisit when

* Search p95 exceeds budget after read replicas + caching, or relevance ranking needs a search engine.
* NestJS 12 / ESM tooling is mature enough to migrate without workarounds.
* Multi-region writes are required (consider partitioning by region or a distributed Postgres).
