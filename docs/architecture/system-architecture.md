# eChargeX — System Architecture

> C4-style views of the eChargeX platform, its key data flows, deployment, scalability, observability and security.
> Companion docs: [mobile architecture](./mobile-architecture.md) · [data model](./data-model.md) ·
> [decisions](./decisions.md) · API-internal ADRs in `docs/architecture/adr/`. Endpoint paths shown here are indicative —
> the API's exported **OpenAPI** document is authoritative.

## 1. Architectural principles

| # | Principle | Consequence |
|---|---|---|
| P1 | **One domain contract** | `packages/shared/src/domain.ts` (zero-dependency) is the source of truth for app, mock backend and API DTOs. |
| P2 | **Vendor-neutral & keyless by default** | MapLibre + OpenFreeMap tiles, deep-link navigation; no proprietary SDK required to run. |
| P3 | **OCPI-aligned, not OCPI-bound** | Location → EVSE/Connector → Tariff model maps to OCPI 2.2.1; v1.0 integrations use a simpler REST + API-key push. |
| P4 | **Stateless API, stateful database** | Horizontal scaling of API containers; PostgreSQL + PostGIS holds truth; caches are disposable. |
| P5 | **Secure & private by design** | RBAC + tenant isolation, hashed secrets, minimal location retention, audit trail. |
| P6 | **Operable** | Structured logs with trace ids, health probes, SLOs, fail-fast config validation. |
| P7 | **Demo-able anywhere** | The mobile app embeds a full mock backend so the product works offline from any API (preview APK, QA, sales). |

## 2. System context (C4 level 1)

```mermaid
flowchart TB
  driver(["EV driver<br/>(guest or DRIVER)"])
  vendor(["Vendor admin<br/>(VENDOR_ADMIN, CPO)"])
  admin(["Platform admin<br/>(PLATFORM_ADMIN)"])
  cpoSys["CPO systems<br/>(CSMS / OCPP back office)"]

  ecx["<b>eChargeX platform</b><br/>Cross-vendor charging-station discovery:<br/>mobile app + REST API /v1"]

  tiles["OpenFreeMap<br/>vector tiles & styles"]
  nav["Google Maps / Apple Maps<br/>(navigation apps on device)"]
  mail["Transactional email<br/>provider"]
  stores["App Store / Google Play"]

  driver -- "find, filter, review, report" --> ecx
  vendor -- "register, manage stations, status, keys" --> ecx
  admin -- "verify vendors, moderate" --> ecx
  cpoSys -- "status push / station sync (X-API-Key)" --> ecx
  ecx -- "map tiles (HTTPS, keyless)" --> tiles
  ecx -- "deep-link hand-off (destination only)" --> nav
  ecx -- "verification & reset emails" --> mail
  stores -- "distribute app binaries" --> driver
```

## 3. Containers (C4 level 2)

```mermaid
flowchart LR
  subgraph Device["User device (iOS / Android)"]
    app["<b>eChargeX mobile app</b><br/>Expo SDK 58 · React Native 0.88<br/>expo-router, TanStack Query, zustand"]
    mock["On-device mock backend<br/>(demo mode, AsyncStorage)"]
    secure["Secure storage<br/>Keychain / Keystore"]
    app --- mock
    app --- secure
  end

  subgraph Edge["Edge"]
    cdn["CDN<br/>(photos, static)"]
    waf["WAF + load balancer<br/>TLS termination"]
  end

  subgraph Platform["eChargeX cloud (India region)"]
    api["<b>REST API</b><br/>NestJS 11 · Node 22<br/>/v1 · OpenAPI · pino logs"]
    db[("PostgreSQL + PostGIS<br/>pg_trgm, citext<br/>Drizzle migrations")]
    obj[("Object storage<br/>station photos, logos")]
    redis[("Redis<br/>(v1.5: cache, rate-limit store)")]
    jobs["Scheduled jobs<br/>(retention, freshness, rollups)"]
    otel["Telemetry collector<br/>(logs, metrics, traces)"]
  end

  cpo["CPO integration worker"]
  tiles["OpenFreeMap tiles"]

  app -- "HTTPS JSON (JWT)" --> waf --> api
  cpo -- "HTTPS JSON (X-API-Key)" --> waf
  app -- "photos" --> cdn --> obj
  app -- "vector tiles" --> tiles
  api --> db
  api -- "signed upload URLs" --> obj
  api -. later .-> redis
  jobs --> db
  api --> otel
```

| Container | Technology | Responsibility | Scales by |
|---|---|---|---|
| Mobile app | Expo SDK 58, RN 0.88 (New Architecture, Hermes), MapLibre RN 11 | Driver, vendor and admin experiences; offline cache; adapter to mock or HTTP | Devices |
| Mock backend | TypeScript in-app, seeded from `@echargex/shared` | Full API behaviour on device for demo/QA | — |
| REST API | NestJS 11, Express, Drizzle ORM, `pg`, Argon2id, helmet, throttler, terminus, swagger, nestjs-pino | Auth, RBAC, search, vendor portal, integrations, admin, audit | Stateless replicas (HPA) |
| Database | PostgreSQL + PostGIS (geography, GiST), pg_trgm (GIN), citext | System of record | Vertical + read replicas |
| Object storage + CDN | S3-compatible bucket + CDN | Photos (EXIF-stripped, resized) | Managed |
| Redis *(v1.5)* | Managed Redis | Geo-cell result cache, distributed rate-limit counters | Managed |
| Jobs | Same API image, job entrypoint (cron) | Retention/erasure, freshness metrics, rating & dashboard rollups | Single leader |
| Telemetry | OpenTelemetry-compatible collector → log/metrics/trace backends | Observability | Managed |

## 4. API components (C4 level 3)

```mermaid
flowchart TB
  subgraph Cross["Cross-cutting (common/)"]
    ctx[Request context<br/>request id / trace id]
    throttle[Throttler guard<br/>IP · user · API key]
    jwt[JWT auth guard]
    roles[Roles guard<br/>RBAC]
    keyg[API-key guard<br/>hash lookup + scopes]
    pipe[Validation pipe<br/>class-validator DTOs]
    problem[Problem-details filter<br/>ApiErrorBody]
  end
  subgraph Modules["Feature modules"]
    auth[Auth<br/>login, register, refresh rotation, reset]
    me[Me<br/>profile, vehicles, favourites, deletion]
    stations[Stations<br/>search, details, reviews, issues]
    portal[Vendor portal<br/>vendor profile, stations, connectors, status, inbox, dashboard]
    integ[Integrations<br/>status push, station sync]
    keys[API keys<br/>create, list, revoke]
    adminm[Admin<br/>verification, suspension, moderation, stats]
    audit[Audit<br/>append-only log]
    health[Health<br/>liveness, readiness]
  end
  dbm[(Database module<br/>Drizzle + pg pool)]
  Cross --> Modules
  stations --> dbm
  portal --> dbm
  integ --> dbm
  auth --> dbm
  me --> dbm
  keys --> dbm
  adminm --> dbm
  portal --> audit
  integ --> audit
  adminm --> audit
  keys --> audit
  audit --> dbm
```

Layering inside each module: **controller** (HTTP, DTOs, guards) → **service** (domain rules, authorisation of
ownership, transactions) → **repository/mapper** (Drizzle queries, row ↔ shared domain mapping). Controllers never
touch the database directly; mappers are the only place that knows both row and domain shapes.

## 5. Key data flows

### 5.1 Station search

```mermaid
sequenceDiagram
  autonumber
  participant UI as Explore screen
  participant H as useStationSearch (TanStack Query)
  participant A as API adapter (http)
  participant API as API /v1/stations
  participant DB as PostgreSQL + PostGIS
  UI->>H: filters + map centre (rounded ~100 m) + radius
  H->>H: cache hit (staleTime 30 s)? serve, else fetch
  H->>A: stations.search(query)
  A->>API: GET /v1/stations?lat&lng&radiusKm&connectorTypes&minPowerKw&availableOnly&sort&page
  API->>API: throttle → validate DTO → normalise (clamp radius ≤ 200 km, pageSize ≤ 200)
  API->>DB: ST_DWithin(geog, point, r) AND published AND vendor APPROVED<br/>+ EXISTS connector filters + ecx_is_open(hours, tz) + trigram text match<br/>ORDER BY sort (distance via ST_Distance) LIMIT/OFFSET
  DB-->>API: rows (stations + connectors)
  API->>API: map rows → StationSearchResult (availability summary, maxPowerKw, minPricePerKwh, isOpenNow)
  API-->>A: 200 page of StationSearchResult (items, total, hasMore)
  A-->>H: data
  H-->>UI: render clustered GeoJSON source + list
  Note over H: persisted to AsyncStorage for offline (24 h)
```

**Query plan expectations:** GiST index on `stations.geog` bounds the candidate set; `connectors(station_id, type,
max_power_kw)` serves connector filters; GIN trigram indexes serve `text`; GIN on `amenities` serves amenity
filters. Opening hours are evaluated in the **station's own IANA time zone** (`ecx_is_open`).

### 5.2 Vendor status push (machine-to-machine)

```mermaid
sequenceDiagram
  autonumber
  participant W as CPO integration worker
  participant G as API-key guard
  participant S as Integrations service
  participant DB as PostgreSQL
  participant AU as Audit
  W->>G: PUT /v1/integrations/connectors/{evseId}/status<br/>X-API-Key: ecx_live_…  {status, observedAt}
  G->>G: hash(key) lookup · not revoked · scope status:write · vendor not SUSPENDED
  G->>S: principal {vendorId, keyId}
  S->>DB: SELECT connector JOIN station WHERE evse_id = $1 AND vendor_id = principal.vendorId
  alt not found / other vendor
    S-->>W: 404 NOT_FOUND (no existence leak)
  else observedAt older than last_status_at
    S-->>W: 200 {ignored: stale}
  else changed
    S->>DB: TX: UPDATE connectors SET status, last_status_at · INSERT connector_status_events(source INTEGRATION)
    S->>AU: integration.status_update (actor API_KEY)
    S->>DB: UPDATE api_keys.last_used_at (debounced)
    S-->>W: 200 Connector
  end
  Note over W,S: Rate limit per key (default 600/min) → 429 RATE_LIMITED + Retry-After
```

Drivers observe the change through polling (station details ≤ 30 s, lists ≤ 60 s while focused) → meets NFR-05
(≤ 60 s p95). Server-push to clients (SSE/WebSocket) is deferred until polling cost or freshness needs justify it.

### 5.3 Authentication and refresh-token rotation

```mermaid
sequenceDiagram
  autonumber
  participant App
  participant API as API /v1/auth
  participant DB as refresh_tokens
  App->>API: POST login {email, password}
  API->>API: Argon2id verify (constant-time, throttled 10/min)
  API->>DB: insert token (family F, hash only)
  API-->>App: {accessToken (15 min JWT), refreshToken, expiresIn}
  Note over App: tokens → SecureStore · user → AsyncStorage
  App->>API: any call → 401 UNAUTHENTICATED (expired)
  App->>API: POST refresh {refreshToken}  (single-flight)
  API->>DB: find by hash · active? → revoke + insert successor (same family)
  API-->>App: new token pair
  alt refresh token already used (replay)
    API->>DB: revoke entire family F
    API-->>App: 401 → app clears session, shows sign-in
  end
```

### 5.4 Vendor lifecycle and visibility

```mermaid
stateDiagram-v2
  [*] --> PENDING: register vendor
  PENDING --> APPROVED: admin approves
  PENDING --> REJECTED: admin rejects (reason)
  REJECTED --> PENDING: vendor resubmits
  APPROVED --> SUSPENDED: admin suspends (reason)
  SUSPENDED --> APPROVED: admin reinstates
  APPROVED --> PENDING: legal name / tax id changed
```

Driver search only returns stations where `stations.is_published = true` **and** `vendors.status = 'APPROVED'`, so
suspension hides a whole network atomically without touching station rows.

### 5.5 Photo upload

1. Vendor picks/takes a photo → app resizes (≤ 1600 px) and re-encodes, stripping EXIF/GPS.
2. App requests an upload slot → API returns a short-lived signed URL scoped to `vendors/{vendorId}/stations/{stationId}/`.
3. App uploads directly to object storage; API stores the resulting CDN URL in `stations.photos`.
4. CDN serves resized WebP variants (thumbnail for lists, full for gallery). In demo mode photos stay as local file URIs or `bundle://station-NN` placeholders.

## 6. Deployment view

Reference deployment on a major cloud in an **India region** (cloud-agnostic; mapping below).

```mermaid
flowchart TB
  users([Mobile apps / CPO systems]) --> dns[DNS + TLS certs]
  dns --> waf[WAF / DDoS protection]
  waf --> lb[Application load balancer<br/>HTTPS, HTTP/2]
  subgraph Region["Primary region (India) · 2–3 availability zones"]
    lb --> svcA[API container AZ-a]
    lb --> svcB[API container AZ-b]
    lb --> svcC[API container AZ-c]
    svcA & svcB & svcC --> pool[Connection pooler]
    pool --> pg[(PostgreSQL + PostGIS primary<br/>Multi-AZ standby)]
    pg -. async replication .-> rr[(Read replica<br/>search & dashboards)]
    svcA & svcB & svcC --> s3[(Object storage)]
    cron[Scheduled job runner] --> pool
    sm[Secrets manager] -.-> svcA & svcB & svcC
  end
  s3 --> cdn[CDN edge]
  pg -. PITR backups + snapshots .-> dr[(DR region India<br/>backup copies)]
  svcA & svcB & svcC --> tel[Telemetry pipeline]
```

| Concern | AWS | Google Cloud | Azure |
|---|---|---|---|
| Containers | ECS Fargate / EKS | Cloud Run / GKE | Container Apps / AKS |
| PostgreSQL + PostGIS | RDS / Aurora PostgreSQL | Cloud SQL / AlloyDB | Azure Database for PostgreSQL (Flexible) |
| Object storage + CDN | S3 + CloudFront | Cloud Storage + Cloud CDN | Blob Storage + Front Door |
| WAF / LB | WAF + ALB | Cloud Armor + HTTPS LB | Front Door WAF + App Gateway |
| Secrets | Secrets Manager | Secret Manager | Key Vault |
| India regions | Mumbai, Hyderabad | Mumbai, Delhi | Central India, South India |

**Runtime configuration** is validated at boot (zod schema; the process refuses to start on invalid config):
`DATABASE_URL`, `JWT_ACCESS_SECRET` (≥ 32 chars), `JWT_ACCESS_TTL_SECONDS` (900), `REFRESH_TOKEN_TTL_DAYS` (30),
`RATE_LIMIT_MAX` (120/min), `AUTH_RATE_LIMIT_MAX` (10/min), `INTEGRATION_RATE_LIMIT_MAX` (600/min),
`DATABASE_STATEMENT_TIMEOUT_MS`, `DEFAULT_STATION_TIMEZONE` (`Asia/Kolkata`), `TRUST_PROXY_HOPS`, `SWAGGER_ENABLED`.
The API container is built once and promoted unchanged dev → staging → production.

## 7. Scalability plan

### 7.1 Capacity assumptions *(estimates for planning)*

| Driver | Year-1 planning value | Load |
|---|---|---|
| Monthly active drivers | 100k–250k | Peak search ≈ 50–150 rps (commute peaks, refetch on focus) |
| Published connectors | 5k–25k | Status pushes on change; ≈ 10–100 writes/s incl. reconciliation batches |
| Stations | 2k–10k | Whole-country dataset fits in memory of a modest DB instance |
| Photos | ≤ 10 per station | CDN-served; origin traffic negligible |

### 7.2 Stages

| Stage | Trigger | Measures |
|---|---|---|
| **S0 — v1.0** | Launch | GiST geography index, trigram + amenity GIN indexes, composite connector index; denormalised `rating_avg/rating_count`; page/radius caps; statement timeouts; 2–3 API replicas; connection pooling; client cache rounding (~100 m) to raise hit rate |
| **S1 — growth** | Search p95 > 200 ms or DB CPU > 60 % | Route search & dashboards to **read replica**; materialise per-station aggregates (`max_power_kw`, `min_price_per_kwh`, `available_count`, connector-type array) updated on connector change; partition `connector_status_events` by month |
| **S2 — v1.5 scale** | > 500 rps or > 50k stations | **Redis geo-cell cache** (key = geohash-6 cell + normalised filter hash, TTL 15 s, invalidated on status change in cell); distributed rate-limit store; **vector-tile endpoint** for the station layer (`ST_AsMVT`) so the map loads tiles instead of JSON pages |
| **S3 — multi-country** | New markets | Region-local deployments with data residency; station `time_zone` already modelled; CDN-cached tiles; async event bus for status ingestion (queue between API and DB writes) |

### 7.3 Performance guardrails

- Search returns at most 200 results/page; map uses clustering client-side, so payloads stay ≤ 150 KB gzip.
- Status-push writes are single-row updates + one insert in one transaction; no fan-out in the request path.
- Dashboard metrics read from rollups, never from raw event scans on request.
- `compression` enabled; HTTP keep-alive; JSON only (no over-fetching: list endpoints return what list UIs need).

## 8. Security architecture

### 8.1 Trust boundaries & controls

```mermaid
flowchart LR
  subgraph Untrusted["Untrusted"]
    dev[Mobile app on user device]
    cpo[CPO systems]
    net[Internet]
  end
  subgraph Edge["Edge boundary"]
    waf[WAF · TLS 1.2+ · HSTS]
  end
  subgraph App["Application boundary"]
    g1[Throttler] --> g2[JWT / API-key guard] --> g3[Roles guard] --> g4[DTO validation] --> svc[Services: ownership checks by vendorId]
  end
  subgraph Data["Data boundary"]
    db[(PostgreSQL · encrypted at rest · least-privilege role)]
    obj[(Object storage · private bucket · signed URLs)]
  end
  dev --> waf
  cpo --> waf
  net --> waf
  waf --> g1
  svc --> db
  svc --> obj
```

| Control | Implementation |
|---|---|
| Authentication | Argon2id; JWT access (15 min, issuer/audience checked); refresh rotation with family revocation on reuse; API keys hashed (`api_keys.key_hash` unique), prefix shown in UI |
| Authorisation | `@Roles()` + guard for `DRIVER` / `VENDOR_ADMIN` / `PLATFORM_ADMIN`; every vendor-scoped query filters by the principal's `vendorId` (tenant isolation in service layer, verified by tests) |
| Input | Whitelisted DTOs (unknown fields rejected), enum validation from shared const arrays, body limit 256 KB, radius/page clamps |
| Output | RFC 7807-style `ApiErrorBody` with `code` + `traceId`; no stack traces; DTO mappers never expose `password_hash`, `key_hash`, token hashes |
| Headers | `helmet` defaults; CORS allow-list for browser origins only (native apps send no Origin) |
| Abuse | Per-route throttling (general 120/min, auth 10/min, integrations 600/min per key); WAF rules; statement timeouts |
| Audit | `audit_log` (actor type USER / API_KEY / SYSTEM, action, entity, metadata, ip, request id) for privileged and integration writes |
| Mobile | Tokens in SecureStore; no secrets in bundle (`EXPO_PUBLIC_*` are public by definition); deep-link params validated |
| Supply chain | Lockfiles, CI dependency & secret scans, pinned base images, image scanning |

### 8.2 STRIDE threat model summary

| Threat | Example against eChargeX | Mitigations | Residual risk |
|---|---|---|---|
| **S**poofing | Stolen refresh token reused; leaked CPO API key; fake vendor registers as a known brand | Rotation + reuse detection; short access TTL; key revocation & `lastUsedAt`; GSTIN uniqueness + manual verification | Medium → monitor key usage anomalies (v1.1) |
| **T**ampering | Vendor A updates Vendor B's connector status; client sets `role` or `vendorId` in payload; review bombing | Ownership enforced server-side from principal; DTO whitelist (no mass assignment); one review per user/station (unique index), rate limits, moderation | Low |
| **R**epudiation | Vendor disputes a status change or a suspension | Append-only `audit_log` + `connector_status_events` with source and request id; admin reasons mandatory | Low |
| **I**nformation disclosure | Enumerating other vendors' EVSEs; leaking driver identities to vendors; precise location in logs | 404 for non-owned resources; vendors see display names only; coordinates truncated in logs; TLS; encrypted storage | Low |
| **D**enial of service | Scripted wide-radius searches; status-push floods; large uploads | Radius ≤ 200 km & page ≤ 200; throttling per IP/user/key; WAF; body limits; direct-to-storage uploads with size caps | Medium (L7 floods) → WAF rate rules |
| **E**levation of privilege | Vendor admin self-approves; driver calls admin endpoints; API key used beyond scope | Role from DB-backed token claims, checked per route; vendor status changes only via admin module; scope check per integration route | Low |

## 9. Observability

| Signal | Implementation | Key items |
|---|---|---|
| **Logs** | `nestjs-pino` JSON logs; request id / trace id on every line; redaction of `authorization`, `x-api-key`, passwords, tokens, emails | Shipped to central log store; 180-day retention for security logs (CERT-In) |
| **Metrics** | RED per route (rate, errors, duration histograms); DB pool saturation; status pushes by vendor and outcome; freshness gauges (share of connectors updated < 15 min) | SLO dashboards: availability 99.9 %, search p95 < 300 ms, push p95 < 150 ms |
| **Traces** | OpenTelemetry-compatible spans: HTTP → service → SQL; `traceId` echoed in `ApiErrorBody` for support correlation | Sampling 10 % baseline, 100 % on errors |
| **Health** | `@nestjs/terminus`: liveness (process) and readiness (DB reachable, migrations applied) | Load balancer and orchestrator probes |
| **Mobile** | `src/services/logger.ts` (levels, redaction); crash reporting SDK in v1.1; client `api_error_shown` and `app_opened.launch_ms` analytics | Store vitals for crash/ANR |
| **Alerts** | Multi-window error-budget burn alerts; push-failure ratio; freshness drop; DB storage/CPU | Pager for SEV1/2 ([release plan § 9](../product/release-and-qa-plan.md#9-incident-response)) |

## 10. Resilience, backup & disaster recovery

| Item | Target / approach |
|---|---|
| Availability | 99.9 % monthly (API replicas across AZs, Multi-AZ database) |
| Backups | Continuous WAL archiving / PITR (RPO ≤ 5 min); daily snapshots copied to second India region |
| Restore drills | Quarterly; documented RTO ≤ 1 h |
| Graceful shutdown | `SHUTDOWN_GRACE_MS` drain on deploys; readiness flips before termination |
| Dependency failure | Tiles unavailable → cached tiles + list view; email delays → in-app status is source of truth; DB read-replica lag → primary fallback for details |
| Client resilience | Retries on idempotent GETs (max 2, no retry on 4xx); persisted cache; offline banner |
