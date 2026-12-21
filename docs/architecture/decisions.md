# eChargeX — Key Architecture Decisions (ADR-lite)

> Platform-level decisions in lightweight ADR form. API-internal ADRs live in `docs/architecture/adr/` (owned by the API
> workstream) and take precedence on API internals. To change a decision, add a new entry that **supersedes** the
> old one; don't rewrite history.

| ADR | Decision | Status |
|---|---|---|
| [001](#adr-001--single-react-native-expo-codebase-for-ios-and-android) | Single React Native (Expo) codebase for iOS + Android | Accepted |
| [002](#adr-002--maplibre--openfreemap-instead-of-google-maps-sdk) | MapLibre + OpenFreeMap instead of Google Maps SDK | Accepted |
| [003](#adr-003--on-device-mock-backend-for-demo-and-qa) | On-device mock backend for demo and QA | Accepted |
| [004](#adr-004--nestjs--postgresqlpostgis--drizzle-orm-prisma-rejected) | NestJS + PostgreSQL/PostGIS + Drizzle (Prisma rejected) | Accepted |
| [005](#adr-005--monorepo-npm-workspaces--standalone-api) | Monorepo: npm workspaces + standalone API | Accepted |
| [006](#adr-006--jwt-access-tokens--rotating-refresh-tokens) | JWT access + rotating refresh tokens | Accepted |
| [007](#adr-007--scoped-vendor-api-keys-for-cpo-integrations) | Scoped vendor API keys for CPO integrations | Accepted |
| [008](#adr-008--shared-zero-dependency-domain-contract-aligned-with-ocpi-221) | Shared zero-dependency domain contract aligned with OCPI 2.2.1 | Accepted |
| [009](#adr-009--tanstack-query-for-server-state-zustand-for-client-state) | TanStack Query + zustand | Accepted |
| [010](#adr-010--navigation-hand-off-via-deep-links) | Navigation hand-off via deep links | Accepted |
| [011](#adr-011--pull-based-availability-freshness-in-v10) | Pull-based availability freshness in v1.0 | Accepted |
| [012](#adr-012--rfc-7807-style-error-envelope-with-stable-codes) | RFC 7807-style error envelope with stable codes | Accepted |

---

## ADR-001 — Single React Native (Expo) codebase for iOS and Android

- **Context.** v1.0 must ship on both platforms quickly with enterprise quality; the team is TypeScript-first and the API is TypeScript; the product is map- and list-heavy with standard native capabilities (location, camera, secure storage, deep links).
- **Decision.** One **Expo SDK 58 / React Native 0.88** app (New Architecture, Hermes) with expo-router, built locally via `expo prebuild` + Gradle/Xcode (EAS optional).
- **Alternatives.** Native Swift + Kotlin (two codebases, ~2× cost); Flutter (strong UI, but no code sharing with the TypeScript API/domain package); PWA (weak background/maps/store presence).
- **Consequences.** ✅ One codebase, shared types with the API, fast iteration, config plugins for native setup. ⚠️ Rapidly moving APIs (pin versions, read package typings), some native modules lag new RN versions, performance discipline needed on low-end Android (see [mobile architecture § 11](./mobile-architecture.md#11-performance-practices)).
- **Revisit when.** A required capability (e.g. CarPlay/Android Auto depth) can't be met through native modules.

## ADR-002 — MapLibre + OpenFreeMap instead of Google Maps SDK

- **Context.** The map is the primary surface. Requirements: no API key needed to build/demo, predictable cost at free-tier scale, vendor neutrality, high-performance clustering, light/dark styles.
- **Decision.** **MapLibre Native** (`@maplibre/maplibre-react-native`) rendering **OpenFreeMap** vector tiles; style URL is configuration (`EXPO_PUBLIC_MAP_STYLE_URL`, `…_DARK`). Station pins are a GeoJSON source with native clustering. Navigation is handed off to Google/Apple Maps (ADR-010). Google Maps Platform (Places autocomplete) is an **optional add-on** when a key is supplied.
- **Alternatives.** Google Maps SDK via react-native-maps (familiar POI-rich basemap, but API key, per-load billing and platform-specific behaviour); Mapbox (excellent, but token + usage billing); Apple MapKit on iOS + Google on Android (two behaviours).
- **Consequences.** ✅ Zero map-licensing cost and no key for the preview APK; open-source stack; one rendering engine on both platforms; GPU clustering scales to thousands of points; tile source swappable (self-host OpenMapTiles/Protomaps if needed). ⚠️ Fewer POIs/business listings than Google basemap; no Google-quality geocoding/places out of the box (text search covers stations/cities; Places is the optional add-on); dependency on a community tile service (mitigated by tile caching and a self-host path).
- **Revisit when.** Basemap quality or tile-service availability fails NFRs, or a commercial partnership changes the economics.

## ADR-003 — On-device mock backend for demo and QA

- **Context.** Stakeholders need an installable APK now, before production infrastructure and keys exist; QA needs deterministic data; sales demos happen offline and in any city.
- **Decision.** The app talks to an **`EChargeXApi` interface** with two implementations: `mock` (default; full business rules, AsyncStorage persistence, simulated latency, seeded from `@echargex/shared` plus stations generated around the device location) and `http` (REST `/v1`). Selected by `EXPO_PUBLIC_API_MODE` at build time.
- **Alternatives.** Hosted staging only (blocks demos on infra/network); MSW-style request mocking (mocks HTTP, not business rules; heavier in RN); static fixtures (no write flows).
- **Consequences.** ✅ Fully functional preview APK anywhere; fast UI development; deterministic tests. ⚠️ Risk of drift between mock and API behaviour → mitigated by shared domain functions (`summarizeAvailability`, `isOpenAt`, geo utils) and an adapter-parity test suite; demo data must never be mistaken for real (DEMO badge, `api_mode` in analytics).
- **Revisit when.** Never removed — it remains the demo/QA mode; scope may shrink once a public sandbox exists.

## ADR-004 — NestJS + PostgreSQL/PostGIS + Drizzle ORM (Prisma rejected)

- **Context.** Need geo radius search with filters at p95 < 300 ms, relational integrity (vendors → stations → connectors), strong typing shared with the app, enterprise conventions (modules, guards, OpenAPI).
- **Decision.** **NestJS 11** (Express) on Node 22; **PostgreSQL + PostGIS** (`geography(Point,4326)` + GiST), `pg_trgm` for text search, `citext` for emails; **Drizzle ORM** with SQL-first migrations (hand-written migrations for extensions and SQL functions such as `ecx_is_open`).
- **Alternatives.** Prisma — rejected: its query engine has historically shipped as platform-specific binaries, which complicates sandboxed/offline CI, slim containers and multi-arch builds, and PostGIS types need raw SQL anyway; TypeORM (decorator-heavy, weaker type inference); MongoDB geospatial (weaker relational integrity and transactions for this domain); Elasticsearch/OpenSearch (great geo search, but a second store to sync — premature at v1.0 scale).
- **Consequences.** ✅ Mature geo indexing in the system of record; typed queries with no codegen step or binary engine; explicit SQL when needed; Nest structure and Swagger for enterprise conventions. ⚠️ Drizzle is younger (fewer batteries, migration tooling less opinionated); PostGIS must be pre-installed on managed databases; custom column types for geography.
- **Revisit when.** Search needs exceed PostGIS capacity after read replicas + caching (scaling stage S2), or full-text relevance demands a search engine.

## ADR-005 — Monorepo: npm workspaces + standalone API

- **Context.** App and API share one domain contract; the mobile toolchain (Metro, Expo autolinking) is sensitive to hoisting; the API has a heavy, independent dependency tree and container build.
- **Decision.** Root **npm workspaces**: `apps/mobile`, `packages/shared`. **`apps/api` is a separate npm project** consuming shared via a `file:` dependency. `packages/shared` has zero runtime dependencies and builds to JS + types.
- **Alternatives.** Single workspace incl. API (dependency conflicts and hoisting issues with RN); polyrepo (contract drift, versioning overhead); Nx/Turborepo (useful later; unnecessary tooling now).
- **Consequences.** ✅ One PR can change contract + app + API; independent API container builds; mobile install stays stable. ⚠️ Must rebuild shared after edits (`npm run build:shared`); two lockfiles to maintain.
- **Revisit when.** More apps (web vendor console, workers) justify a task-graph build tool.

## ADR-006 — JWT access tokens + rotating refresh tokens

- **Context.** Mobile clients need long-lived sessions without long-lived bearer credentials; must support revocation, sign-out and theft detection; API should stay stateless for request auth.
- **Decision.** Short-lived **JWT access tokens** (15 min, issuer/audience validated) + opaque **refresh tokens** (30 days) stored **hashed** server-side, **rotated on every use** with a `family_id`; reuse of a rotated token revokes the whole family. Client stores tokens only in SecureStore; refresh is single-flight. Passwords hashed with **Argon2id**.
- **Alternatives.** Long-lived JWTs (no revocation); server sessions with cookies (awkward for native clients and M2M); third-party IdP now (cost/complexity before SSO is needed — kept for enterprise vendors later).
- **Consequences.** ✅ Stateless request auth; revocable sessions; replay detection; standard for mobile. ⚠️ Role/vendor changes take effect within the access-token lifetime unless sensitive routes re-check the DB (admin and vendor-status-sensitive routes do); token table needs cleanup jobs.
- **Revisit when.** Enterprise vendors require SSO (SAML/OIDC) — add an IdP for vendor/admin roles.

## ADR-007 — Scoped vendor API keys for CPO integrations

- **Context.** CPOs must push live connector status machine-to-machine. Most can call a REST endpoint today; fewer can run OCPI 2.2.1 peer connections. Keys must be safe to issue self-serve.
- **Decision.** Vendor-issued **API keys** sent as `X-API-Key`; high-entropy secret with visible prefix (`ecx_live_…`), stored as a **hash**, **scoped** (`stations:read`, `stations:write`, `status:write`), revocable, `last_used_at` tracked, rate-limited per key (default 600/min), every write audited with actor type `API_KEY`. Status updates address connectors by OCPI-style **EVSE id**, ignore out-of-order `observedAt`, and return 404 for EVSEs of other vendors. **Full OCPI 2.2.1** (Locations/Tariffs pull in v1.5, roaming in v2.0) builds on the same OCPI-aligned model.
- **Alternatives.** OCPI-only (high barrier for small CPOs; slows supply); OAuth2 client credentials (stronger but heavier for v1.0; candidate for Enterprise tier); webhooks from eChargeX to CPOs (wrong direction for status).
- **Consequences.** ✅ Integration in hours, not weeks; simple to document and test in a sandbox. ⚠️ Shared-secret model (mitigated by hashing, scopes, rotation, revocation, rate limits); a second integration path to maintain once OCPI lands.
- **Revisit when.** Enterprise tier requires OAuth2/mTLS, or OCPI adoption among partners makes the custom path redundant.

## ADR-008 — Shared zero-dependency domain contract aligned with OCPI 2.2.1

- **Context.** Three consumers (app, mock backend, API) must agree on types and rules; future roaming requires OCPI compatibility.
- **Decision.** `@echargex/shared` holds types, `as const` enum arrays (also used to generate DB enums), display metadata (labels, icons, tones), geo utilities, availability rules and seed data — **no runtime dependencies**. Changes are additive and backwards-compatible. The model follows OCPI concepts (Location → EVSE/Connector → Tariff, CPO party id) with documented gaps ([data model § 7](./data-model.md#7-gaps-and-recommended-additive-contract-changes)).
- **Alternatives.** OpenAPI-first codegen (good for HTTP DTOs, but doesn't carry shared logic/metadata); duplicate types per app (drift).
- **Consequences.** ✅ One source of truth; identical availability and opening-hours logic on device and server. ⚠️ Contract changes need coordination across workstreams; OpenAPI must be kept in sync (contract tests).

## ADR-009 — TanStack Query for server state, zustand for client state

- **Context.** The app is mostly a cache of server data with offline needs, plus small amounts of UI state (filters, preferences, session).
- **Decision.** **TanStack Query v5** for all server state (hierarchical query keys, persisted cache for public discovery data only, NetInfo/AppState wiring); **zustand** stores for client state; **react-hook-form + zod** for forms.
- **Alternatives.** Redux Toolkit + RTK Query (more boilerplate); Apollo/GraphQL (no GraphQL API); React context only (re-render costs, no cache semantics).
- **Consequences.** ✅ Caching, retries, offline and invalidation solved once; small, selector-based stores avoid map re-renders. ⚠️ Discipline required to keep server data out of zustand.

## ADR-010 — Navigation hand-off via deep links

- **Context.** Drivers need turn-by-turn directions; building navigation is costly and outside our differentiation.
- **Decision.** "Navigate" opens the platform maps app via deep links/intents (Android: Google Maps navigation intent → `geo:` → web; iOS: Apple Maps → Google Maps → web). Only destination coordinates leave the app. `navigation_started` is the north-star event.
- **Alternatives.** In-app navigation SDK (licensing cost, keys, large binary); routing API + own guidance (huge scope).
- **Consequences.** ✅ No key, best-in-class navigation, tiny scope. ⚠️ We lose visibility after hand-off (arrival/charge confirmation needs the v1.1 "Did you charge?" check-in).

## ADR-011 — Pull-based availability freshness in v1.0

- **Context.** NFR-05 requires status changes visible to a viewing driver within 60 s p95. Real-time push adds infrastructure (WebSockets/SSE, fan-out, connection management on mobile).
- **Decision.** Clients **poll while focused** (station details 30 s, lists ≤ 60 s) and refetch on focus/reconnect; the server stores `lastStatusAt` and the UI shows freshness labels.
- **Alternatives.** WebSockets/SSE (true real-time, more ops); push notifications for every change (noisy, costly).
- **Consequences.** ✅ Simple, cache-friendly, horizontally scalable. ⚠️ Extra requests while screens are open (bounded by focus-only polling and caching).
- **Revisit when.** Concurrent viewers make polling more expensive than a push channel, or v2.0 sessions require live charging telemetry.

## ADR-012 — RFC 7807-style error envelope with stable codes

- **Context.** Mobile UX and CPO integrations need machine-readable errors and support correlation.
- **Decision.** All errors return `ApiErrorBody { type, title, status, detail, code, traceId, errors[] }` with a closed set of `ApiErrorCode`s (`VALIDATION_FAILED`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `VENDOR_NOT_APPROVED`, `INTERNAL`). The app maps codes to UX ([mobile architecture § 10](./mobile-architecture.md#10-error-handling)); the mock backend emits the same codes.
- **Consequences.** ✅ Consistent handling across app, mock and integrations; `traceId` links user reports to logs. ⚠️ New codes are contract changes (additive only).
