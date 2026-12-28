# eChargeX API (`apps/api`)

Production REST API for eChargeX — the cross-vendor EV charging-station discovery platform.
Drivers search and review stations; charging-point operators (CPOs, "vendors") register, manage
stations and push live connector status; platform admins verify vendors.

| | |
|---|---|
| Runtime | Node 22, NestJS 11 (Express 5), TypeScript strict |
| Data | PostgreSQL 16 + PostGIS 3 (`geography(Point,4326)` + GiST), `pg_trgm`, `citext` |
| Data access | Drizzle ORM 0.45 + SQL-first migrations (drizzle-kit) |
| Contract | `@echargex/shared` (`packages/shared/src/domain.ts`) — every response DTO `implements` a domain type |
| Docs | Swagger UI `/docs`, OpenAPI JSON `/docs-json`, exported to [`docs/api/openapi.json`](../../docs/api/openapi.json) |
| Integration guide | [`docs/api/integration-guide.md`](../../docs/api/integration-guide.md) |
| Decision record | [`docs/architecture/adr/0001-nestjs-postgresql-postgis-drizzle.md`](../../docs/architecture/adr/0001-nestjs-postgresql-postgis-drizzle.md) |

## Quick start (local)

Prerequisites: Node 22, PostgreSQL 16 with PostGIS 3 (or Docker), the shared package built.

```bash
# from the repo root: build the shared domain package (the API consumes its dist/)
npm run build:shared

cd apps/api
npm ci
cp .env.example .env                      # adjust DATABASE_URL if needed

# Option A — Docker database only
docker compose up -d db

# Option B — an existing PostgreSQL (needs postgis, pg_trgm, citext available)
#   createuser -P echargex && createdb -O echargex echargex
#   psql -d echargex -c 'CREATE EXTENSION postgis; CREATE EXTENSION pg_trgm; CREATE EXTENSION citext;'

npm run db:migrate                         # applies src/database/migrations
npm run db:seed                            # idempotent demo data (135 stations, 10 vendors, 625 reviews)
npm run start:dev                          # http://localhost:3000/v1 · docs at /docs
```

Demo accounts (seed): `driver@echargex.demo`, `vendor@echargex.demo` (Voltaro Energy, APPROVED),
`pending.vendor@echargex.demo` (PENDING vendor), `admin@echargex.demo` — password `Demo@1234`.

Point the mobile app at it with `EXPO_PUBLIC_API_MODE=http EXPO_PUBLIC_API_BASE_URL=http://<host>:3000/v1`.

### Full stack with Docker Compose

```bash
cd apps/api
export JWT_ACCESS_SECRET=$(openssl rand -base64 48)
docker compose --profile demo up --build    # db → migrate → seed → api ; drop --profile demo for an empty DB
curl localhost:3000/health/ready
```

The image is built from the **repository root** (`docker build -f apps/api/Dockerfile .`) because it
includes `packages/shared`. It is multi-stage, runs as the non-root `node` user, contains only
production dependencies, has a `HEALTHCHECK` on `/health/live` and handles `SIGTERM` gracefully.
Migrations are a separate one-off command (`node dist/cli/migrate.js`), run before rolling out.

## Scripts

| Script | What it does |
|---|---|
| `npm run start:dev` | Watch mode (`nest start --watch`) |
| `npm run build` / `npm run start:prod` | Compile to `dist/` (migrations copied as assets) / run `node dist/main.js` |
| `npm run lint` · `npm run typecheck` · `npm run format` | ESLint (type-checked rules, zero warnings) · `tsc --noEmit` · Prettier |
| `npm test` | Unit tests (`src/**/*.spec.ts`, no database) |
| `npm run test:e2e` | End-to-end tests (`test/*.e2e-spec.ts`) against a real PostgreSQL — see below |
| `npm run test:cov` | Unit tests with coverage |
| `npm run db:generate` | Generate a migration from `src/database/schema.ts` (drizzle-kit) |
| `npm run db:migrate` · `npm run db:seed` · `npm run db:reset` | Apply migrations · load demo data (refused in production unless `ALLOW_DEMO_SEED=true`) · drop + migrate + seed (refused in production) |
| `npm run db:bootstrap` | Migrate, then seed demo data **only if the database has no users** (idempotent; production image: `node dist/cli/bootstrap.js`, `BOOTSTRAP_SEED=false` to never seed) |
| `npm run openapi:export` | Build, then write the OpenAPI document to `docs/api/openapi.json` (no DB needed) |

### End-to-end tests

The e2e suite boots the real Nest application in-process (supertest) against a dedicated database.
`test/global-setup.ts` runs the migrations, truncates all tables and seeds the deterministic dataset
(`createSeedDataset({ seed: 42 })`) once per run; specs create their own users/vendors with unique ids.

```bash
createdb -O echargex echargex_test   # once (extensions: postgis, pg_trgm, citext)
TEST_DATABASE_URL=postgres://echargex:echargex@localhost:5432/echargex_test npm run test:e2e
```

`TEST_DATABASE_URL` defaults to the URL above. Suites: `auth/driver journey`, `vendor journey`
(register → pending restrictions → admin approval → stations → API keys → integration status push →
suspension → revocation → audit), `search` (exact filter/sort/pagination semantics on a controlled
fixture), `platform` (health, OpenAPI, request ids, CORS, error envelope, SQL ⇄ shared opening-hours
parity, seed idempotency), `commerce` (wallet, sessions, bookings, earnings, revenue), `partner accounts` (booking
detail & timeline, service reviews, self-serve plan change, payout account) and `rate limiting`.

## Architecture

```
src/
├── main.ts / app.factory.ts     bootstrap: helmet, compression, body limit, CORS allow-list, URI versioning (/v1),
│                                validation pipe, error filter, Swagger, graceful shutdown (SIGTERM drain + watchdog)
├── app.module.ts                global guards in order: throttler → JWT → roles
├── config/                      zod-validated environment (fails fast, rejects placeholder secrets in production)
├── common/
│   ├── auth/                    JwtAuthGuard (global; @Public routes are optional-auth), RolesGuard, throttler tracker
│   ├── decorators/              @Public @Roles @VendorAccess @RequireScopes @RateLimitProfile @CurrentUser …
│   ├── errors/ + filters/       AppException + ProblemDetailsFilter → ApiErrorBody (RFC 7807-style, stable codes)
│   ├── http/                    request-id context (AsyncLocalStorage), validation (dot-path field errors), OpenAPI builder
│   ├── logging/                 nestjs-pino: JSON logs, request ids, secret redaction
│   └── security/                Argon2id hashing, password policy, constant-time compare
├── database/                    Drizzle schema, migrations (SQL), migrator, seeder
├── cli/                         migrate · seed · reset · export-openapi
└── modules/
    ├── auth/                    register (driver/vendor), login, refresh rotation + reuse detection, logout, password reset
    ├── users/                   /me profile, account deletion (anonymisation), vehicles, favourites
    ├── stations/                public search + details, vendor commands (create/replace/delete/status), EVSE ids
    ├── vendors/                 public vendor directory
    ├── feedback/                reviews (upsert, rating aggregates), issue reports
    ├── vendor-portal/           /vendor/** — profile, dashboard, stations, issues, review replies, API keys
    ├── api-keys/                key issuance/hashing + ApiKeyGuard (X-API-Key, scopes)
    ├── integrations/            /integrations/** — machine-to-machine station & connector-status API
    ├── admin/                   vendor verification, platform stats, audit log
    ├── commerce/                super app: marketplace (/services, /commission-plans), wallet + PaymentProvider seam,
    │                            charging sessions (reserve/start/stop), bookings + service reviews, partner ledger/earnings/
    │                            payouts, self-serve plan switch, payout account + PayoutProvider seam, revenue
    ├── audit/                   append-only audit trail (actor, action, entity, ip, request id)
    └── health/                  /health/live, /health/ready (PostgreSQL + PostGIS)
```

### Search

`GET /v1/stations/search` is a single SQL statement: `ST_DWithin` on the `geography` column (GiST)
for the radius, `ST_Distance` for ordering, an `EXISTS` sub-query so that **type, power and
`availableOnly` filters apply to the same connector**, `ecx_is_open(opening_hours, time_zone, now())`
(SQL mirror of the shared `isOpenAt`, evaluated in the *station's* time zone), `ILIKE` over name / vendor / city /
address / postcode (wildcards escaped; trigram GIN indexes on name and city), and `count(*) over ()` for totals.
Only stations that are **published and belong to an APPROVED vendor** are public — suspending a vendor
hides all its stations instantly (404 on details), while the owner and admins still see them.

Bounds: `radiusKm` 0.1–200 (default 25), `pageSize` 1–200 (default 50), `sort` = `DISTANCE | POWER |
PRICE | RATING` (price: nulls last; rating: average then count; ties broken by distance, then id). Without a reference point, details return
`distanceKm: 0`.

### Authentication & authorisation

* **Access tokens**: JWT HS256, 15 min, `iss`/`aud` validated, claims `sub`, `role`, `vid` (vendor), `typ=access`.
* **Refresh tokens**: opaque `<uuid>.<256-bit secret>`, only the SHA-256 is stored; single-use rotation within a
  family; presenting a rotated token revokes the whole family (theft detection, audited). Logout, password reset and
  account deletion revoke sessions.
* **Passwords**: Argon2id (19 MiB, t=2), policy ≥ 8 chars with letters and digits; login timing is equalised for
  unknown e-mails.
* **Roles**: `DRIVER`, `VENDOR_ADMIN`, `PLATFORM_ADMIN` (`@Roles`). Vendor routes additionally load the vendor's
  current status from the database on every request (`VendorAccessGuard`), so approvals/suspensions apply
  immediately regardless of token age:

  | Access level | PENDING | APPROVED | REJECTED | SUSPENDED |
  |---|---|---|---|---|
  | read (profile, stations, dashboard, issues, reviews, key list/revoke) | ✅ | ✅ | ✅ | ✅ |
  | profile edit (REJECTED → re-submitted as PENDING) | ✅ | ✅ | ✅ | ❌ |
  | drafts (create/edit/delete **unpublished** stations, manual status) | ✅ | ✅ | ❌ | ❌ |
  | approved (publish, API keys, issue workflow, review replies) | ❌ | ✅ | ❌ | ❌ |

  Denials answer `403 VENDOR_NOT_APPROVED`.
* **API keys** (`X-API-Key: ecx_live_<40 base62>`): SHA-256 stored + 13-char display prefix, scopes
  `stations:read | stations:write | status:write`, max 20 active per vendor, revocable, `lastUsedAt` tracked,
  rejected while the vendor is not APPROVED.

### Errors

Every error — validation, auth, not-found routes, malformed JSON, oversized bodies, rate limits, database
constraint violations — is rendered as `ApiErrorBody`:

```json
{ "type": "https://api.echargex.app/problems/validation-failed", "title": "Validation failed", "status": 400,
  "code": "VALIDATION_FAILED", "detail": "Request validation failed", "traceId": "4b0c…",
  "errors": [{ "field": "connectors.0.maxPowerKw", "message": "maxPowerKw must not be less than 0.5" }] }
```

Field paths use dots and array indices (`company.taxId`, `connectors.0.tariff.currency`). Unknown properties
are rejected (`forbidNonWhitelisted`). 5xx responses never leak internals; the `traceId` equals the
`X-Request-Id` response header and the `reqId` in logs.

### Rate limits (per window of `RATE_LIMIT_TTL_SECONDS`, default 60 s)

| Bucket | Applies to | Key | Default |
|---|---|---|---|
| `default` | all routes except integrations & health | client IP | 120 |
| `auth` | each `/v1/auth/*` route | client IP | 10 |
| `integration` | `/v1/integrations/*` | API key | 600 |

429 responses use code `RATE_LIMITED` and carry `Retry-After-<bucket>`. Set `TRUST_PROXY_HOPS` behind a load
balancer so the real client IP is used.

### Observability

JSON logs (pino) with `reqId`, method, route, status and latency; `Authorization`, `Cookie`, `X-API-Key`,
passwords and tokens are redacted. Health probes are excluded from access logs. The audit log
(`GET /v1/admin/audit-log`) records vendor registration and status changes, profile edits, commission changes
(admin) and self-serve plan switches, payout account updates (method + last 4 only), station create/update/delete,
API key create/revoke, account deletion, password resets and refresh-token reuse.

### Configuration

All variables are documented in [`.env.example`](./.env.example) and validated by `src/config/env.ts` at
startup. Production requires a real `JWT_ACCESS_SECRET` (≥ 32 chars, not the placeholder); set `DATABASE_SSL=true`
for managed databases; restrict `CORS_ORIGINS` (browser origins only — native apps don't send `Origin`).

## Contract notes / deviations

* List endpoints of the portal (`/vendor/stations`, `/vendor/issues`, `/vendor/reviews`, `/vendor/api-keys`,
  `/admin/vendors`, `/me/favorites…`) return bare arrays (the mobile client accepts arrays or `{ items }`);
  search, reviews, audit log and `/integrations/stations` are paginated (`Paginated<T>`).
* `PUT /vendor/stations/:id` ignores `status` on **existing** connectors (matched by `id`) — live status only
  changes through `PATCH …/connectors/:id/status` or the integration API; new connectors may carry an initial
  status (default `AVAILABLE`). EVSE ids are generated as `<CC>*<PARTY>*E<8 hex>*<n>` when not supplied.
* Integration status pushes accept `observedAt` (alias `timestamp`); older-than-stored updates are acknowledged and
  ignored; future timestamps are clamped to the server clock.
* `AdminStats` is defined by the API (matches the mobile type and adds `publishedStations`, `availableConnectors`,
  `vendorAdmins`, `reviews`).
* Vendor dashboard totals, rating and open issues are live; the 7-day sessions/energy/revenue series are
  deterministic synthetic values derived from the vendor's published connectors until charging-session data
  exists (no CPO session feed in v1.0).
* Commerce (`src/modules/commerce`): `GET /me/sessions/active` answers `200` with JSON `null` when there is no live
  session. Public vendor views (`/vendors…`) omit `commissionPlan` / `commissionRateOverridePct` (owner and admin views
  include them). Money rules mirror the mobile demo backend (`apps/mobile/src/api/mock/commerce.ts`): the reservation
  fee is charged at reserve time, `stop` charges `total − fee`, live energy is capped by battery and wallet (balances never
  go negative), reservations expire lazily (→ CANCELLED, connector freed). Earnings, payouts and revenue are computed by
  the shared `computeVendorEarnings` / `buildPayouts` / `computePlatformRevenue` over SQL aggregates of `ledger_entries`;
  payouts are derived from the ledger (the seeded `payouts` table is kept as history for a future payout job).
* Partner accounts & service reviews (migration `0004_booking_reviews_payout_accounts`):
  * `GET /me/bookings/:id` (own bookings only, else 404) and every booking response carry the timeline
    (`startedAt`, `completedAt`, `cancelledAt`, `cancelledBy`, `refundedMinor`) and the driver's `review`.
  * `POST /me/bookings/:id/review` (COMPLETED only, once → 409; rating 1–5, comment ≤ 500 → 400) answers **200** with
    the booking; the review row, the service's rating (`addToRating`) and the vendor's overall rating are written in one
    transaction. Vendor ratings (`modules/vendors/vendor-rating.ts`) = published stations' reviews + published services'
    ratings via the shared `ratingFromServices` (as the demo backend), recomputed on station/service reviews,
    (un)publishing and deletion, and by the seed. Reviews are
    public as `GET /services/:id/reviews` (published services of APPROVED partners, pageSize ≤ 50) under
    `reviewAuthorName` ("Aarav S."); account deletion turns the author into "Deleted user".
  * `PUT /vendor/commission-plan` applies the shared `canChangePlanSelfServe` (REJECTED / SUSPENDED → `403 FORBIDDEN`);
    a blocked change is `409 CONFLICT` with RFC 7807 extension members `reason` and `availableAt`
    (`AppException` extensions, rendered by the problem filter).
  * `GET /vendor/payout-account` answers `200` with JSON `null` when none exists; `PUT` validates with the shared
    `validatePayoutAccountInput`, hands the full details to the `PayoutProvider` seam (`payout-provider.ts`;
    simulated: `SIMULATED-FA-…` reference, `VERIFIED` at once; TODO RazorpayX fund accounts) and stores only the
    holder, last 4 digits, IFSC + bank name or the masked UPI id (one row per vendor; DB checks enforce the shape).
* Password-reset e-mails are not sent yet (no mail provider); outside production the token is logged at `warn`.
