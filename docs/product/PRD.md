# eChargeX — Product Requirements Document (PRD)

| | |
|---|---|
| **Product** | eChargeX — cross-vendor EV charging-station discovery platform |
| **Release** | v1.0 (MVP) — preview APK Dec 2026, store GA target Q1 2027 |
| **Status** | Approved for build · living document |
| **Owner** | Product Management (eChargeX) |
| **Last updated** | 2026-12-21 |
| **Related** | [Personas & journeys](./personas-and-journeys.md) · [User stories](./user-stories.md) · [Roadmap](./prioritization-and-roadmap.md) · [Metrics](./metrics-and-analytics.md) · [System architecture](../architecture/system-architecture.md) · [Data model](../architecture/data-model.md) |

---

## 1. Problem statement

EV charging in India is supplied by a **fragmented field of charging-point operators (CPOs)** — utilities,
oil-marketing companies, auto OEMs, start-ups, hotels, malls and small independent site hosts. Each large
network ships its own app; many small operators have no digital presence at all.

As a result, an EV driver who wants to answer the simple question *"Where is the nearest working charger
that fits my car, and is it free right now?"* typically has to:

1. Install and sign up for **several single-network apps**, each of which shows only its own chargers.
2. Cross-check general-purpose map apps whose charger data is often incomplete or stale.
3. Gamble on arrival — the charger may be occupied, broken, closed, customer-only or priced differently.

On the supply side, **small and mid-size CPOs struggle to be discovered**, and large CPOs have no neutral
channel through which to publish real-time availability to drivers who don't use their app.

**eChargeX solves this with one vendor-neutral app**: any CPO, whatever the brand, registers and lists its
stations (manually or via API); drivers search, filter and navigate to any listed charger with live status.

## 2. Vision

> **"Every charger, one app, always current."**
> eChargeX becomes the neutral, trusted layer between India's (and later the world's) EV drivers and every
> charging network — first for *finding* a charger, later for *using and paying for* it.

## 3. Goals and non-goals

### 3.1 Goals (v1.0)

| # | Goal | Measured by (see [metrics](./metrics-and-analytics.md)) |
|---|---|---|
| G1 | Drivers find a compatible, available charger near them in **under 30 seconds** from app open. | Median time-to-first-station-view; search success rate |
| G2 | Become the **cross-vendor source of truth** for listed stations, with trust signals (verified vendor, last-updated time, reviews). | # verified vendors, % connectors with status < 15 min old |
| G3 | Let any CPO **self-onboard and publish** stations in under 30 minutes, with optional machine-to-machine live status. | Vendor onboarding funnel; time-to-first-publish |
| G4 | Ship an **enterprise-grade foundation**: secure, observable, accessible, store-compliant, single codebase for iOS + Android. | NFR compliance (§8), crash-free ≥ 99.5 %, store approval |
| G5 | Drive drivers to chargers: **Weekly Qualified Navigations** is the north-star. | NSM (§12) |

### 3.2 Non-goals (v1.0) — see [roadmap](./prioritization-and-roadmap.md)

- In-app payments, wallets and charging-session start/stop (OCPP via CPO) — **v2.0**.
- Reservations / slot booking — **v2.0**.
- Route planner with charging stops and state-of-charge modelling — **v1.5**.
- In-app turn-by-turn navigation — we **hand off** to Google Maps / Apple Maps (deep links, no key).
- Plug & Charge (ISO 15118), loyalty programmes — **v2.0+**.
- Web vendor console — **v1.5** (vendors use the mobile vendor portal in v1.0).
- Full OCPI 2.2.1 hub roaming — **v2.0** (v1.0 data model is OCPI-aligned; integrations use eChargeX API keys).
- Push notifications for favourite-station availability — **v1.1**.
- Languages beyond English (Hindi, Tamil, Kannada, Marathi, Bengali…) — **v1.1** (i18n framework ships in v1.0).
- Battery-swapping station discovery — under evaluation (see risks R9).

## 4. Target users and personas

Full persona cards and journeys: [personas-and-journeys.md](./personas-and-journeys.md).

| Segment | Persona | Role in app | Primary need |
|---|---|---|---|
| EV driver | **Priya** — daily urban commuter (4W) | `DRIVER` (guest allowed) | Reliable charger near office/home, known price |
| EV driver | **Arjun** — inter-city traveller (4W) | `DRIVER` | Fast DC charger on the highway that is *working and free* |
| EV driver | **Ravi** — fleet / taxi driver (4W, ride-hailing) | `DRIVER` | Cheapest compatible charger, minimal downtime |
| EV driver | **Meena** — 2W/3W rider | `DRIVER` | Low-power AC / Bharat-standard points nearby |
| Vendor (CPO) | **Kavya** — ops manager, small network (≈12 sites) | `VENDOR_ADMIN` | Get discovered, keep listings current with little effort |
| Vendor (CPO) | **Sandeep** — head of network ops, large network | `VENDOR_ADMIN` | Publish 1,000+ connectors with live status, protect brand |
| Integration | **Vikram** — integration engineer at a CPO | API key holder | Push live status from the CPO's CSMS reliably |
| Platform | **Farah** — eChargeX trust & safety / ops | `PLATFORM_ADMIN` | Verify vendors fast, keep fraud and spam out |

## 5. Jobs-to-be-done

| ID | When… | I want to… | So I can… | Persona |
|---|---|---|---|---|
| J1 | my battery is getting low in an unfamiliar area | see compatible chargers near me that are available now | charge without detours or waiting | Arjun, Priya |
| J2 | I plan a stop on a highway | filter to fast DC chargers with amenities | charge and rest at the same time | Arjun |
| J3 | I drive for a living | compare prices across networks | protect my daily earnings | Ravi |
| J4 | I ride a 2W/3W | find low-power / Bharat AC-001 points | top up during the day | Meena |
| J5 | I arrive at a broken charger | report it quickly | warn other drivers and get it fixed | all drivers |
| J6 | I open a new charging site | list it once, for all drivers | earn utilisation without building an app | Kavya |
| J7 | my chargers change state | have the change appear everywhere automatically | avoid angry customers at occupied/broken bays | Sandeep, Vikram |
| J8 | a new operator applies | verify they are a real business | keep the marketplace trustworthy | Farah |

## 6. Scope — v1.0 (MVP)

```mermaid
flowchart LR
  subgraph Driver["Driver experience (guest + signed-in)"]
    D1[Onboarding & location primer] --> D2[Map / list discovery]
    D2 --> D3[Filters & search]
    D2 --> D4[Station details]
    D4 --> D5[Navigate hand-off]
    D4 --> D6[Favourite · Review · Report issue]
  end
  subgraph Vendor["Vendor portal (VENDOR_ADMIN)"]
    V1[Register business] --> V2[PENDING verification]
    V2 --> V3[Manage stations & connectors]
    V3 --> V4[Live status · pricing · photos]
    V3 --> V5[Dashboard · reviews · issues · API keys]
  end
  subgraph Admin["Platform admin"]
    A1[Verification queue] --> A2[Approve / reject / suspend]
  end
  V2 -. reviewed by .-> A1
  V4 -. visible to .-> D2
  D6 -. lands in .-> V5
```

Two runtime modes ship in v1.0 (see [mobile architecture](../architecture/mobile-architecture.md)):
**demo mode** (on-device mock backend with synthetic data, used for the preview APK and QA) and
**connected mode** (HTTP adapter to the `/v1` REST API).

## 7. Functional requirements

Priority uses MoSCoW: **M** = Must (release-blocking), **S** = Should, **C** = Could. Traceability to user
stories is in [user-stories.md § Traceability](./user-stories.md#traceability-matrix).

### E1 — Onboarding & Authentication

| ID | Requirement | Pri |
|---|---|---|
| FR-01 | First-run onboarding: up to 3 skippable value screens, ending in a **location primer** that explains *why* location is needed before the OS permission dialog is shown. | M |
| FR-02 | **Guest mode**: map, list, search, filters and station details work without an account. Actions needing identity (favourite, review, report, vehicles) prompt sign-in and resume the action afterwards. | M |
| FR-03 | Driver registration with name, email, password (≥ 8 chars, upper, lower, digit, symbol), optional phone, and acceptance of the current terms version (`TERMS_VERSION`). | M |
| FR-04 | Email + password sign-in. In demo mode, one-tap fill for the three demo accounts. | M |
| FR-05 | Sessions persist across restarts (tokens in secure storage); access tokens refresh silently using rotating refresh tokens; sign-out revokes the refresh token server-side. | M |
| FR-06 | **Role-based home**: `DRIVER` → driver tabs; `VENDOR_ADMIN` → vendor portal (with a "Driver view" switch); `PLATFORM_ADMIN` → admin console (with driver view). | M |
| FR-07 | Forgot-password flow via emailed one-time link/code (connected mode; simulated in demo mode). | S |
| FR-08 | **In-app account deletion** (store requirement): confirms consequences, deletes/anonymises data per [retention policy](./compliance-privacy-security.md#4-data-inventory-and-retention), signs out. | M |

### E2 — Discover (map, list, search, filters)

| ID | Requirement | Pri |
|---|---|---|
| FR-10 | Full-screen **map** (MapLibre + OpenFreeMap vector tiles) with GPU-clustered station layer; pins coloured by station availability (`AVAILABLE`/`BUSY`/`OFFLINE`/`UNKNOWN`) **and** distinguished by icon/shape, not colour alone. | M |
| FR-11 | **List view** of the same result set with sort by distance (default), power, price, rating (`STATION_SORTS`); toggle between map and list preserves filters and position. | M |
| FR-12 | **Text search** matching station name, vendor name, city or locality. | M |
| FR-13 | **Filters**: connector types, minimum power band (`POWER_BANDS`: any/7/25/50/120 kW+), available now, open now, 24×7 only, networks (vendors), amenities, minimum rating, free parking only. Active-filter count badge and one-tap reset. | M |
| FR-14 | **"Fits my vehicle"** toggle that applies the primary vehicle's connector types; on by default once a vehicle exists. | S |
| FR-15 | Search radius defaults to 25 km (max 200 km). When the user pans the map away from the last search, show **"Search this area"**. | M |
| FR-16 | Tapping a pin or cluster: cluster zooms in; pin opens a **preview card** (name, network, distance, `x of y available`, max kW, from-price, open-now). | M |
| FR-17 | **Location denied / unavailable**: fall back to default centre (Bengaluru, `DEFAULT_CENTER`), show a non-blocking banner to enable location, and allow text search for a city. Approximate location (Android 12+/iOS) is fully supported. | M |
| FR-18 | Availability on visible results refreshes automatically while the screen is focused (≤ 60 s) and on pull-to-refresh. | M |
| FR-19 | Empty-state guidance when filters return nothing (e.g. "Remove *Available now* to see 12 more stations"). | S |

### E3 — Station details

| ID | Requirement | Pri |
|---|---|---|
| FR-20 | Station details: photo carousel, name, network with **verified badge**, address, distance, opening hours with open-now state (incl. overnight periods), access type, parking fee & notes, phone (tap-to-call), amenities. | M |
| FR-21 | Connector list: type, power type, max kW, status with icon + label, tariff (per kWh, per minute, session fee, idle fee, currency) and **last-updated time** per connector. | M |
| FR-22 | **Navigate** hand-off: Google Maps or Apple Maps (iOS default) via deep link/intent with the station coordinates; user can set a preferred app. | M |
| FR-23 | **Share** station (deep link `echargex://station/{id}`, plus https link when web is live). | S |
| FR-24 | Rating summary and most-recent reviews, including vendor replies; "See all reviews". | M |
| FR-25 | **Freshness labelling**: status older than 15 min shows "Updated N min ago"; older than 24 h shows "Status not recently confirmed" and is treated as *Unknown* for the "Available now" filter. | S |
| FR-26 | Deep links to a station open the details screen (cold and warm start), with graceful "Station no longer available" state. | S |

### E4 — Favourites & Vehicles

| ID | Requirement | Pri |
|---|---|---|
| FR-30 | Signed-in drivers can favourite/unfavourite a station from preview card, details and list; favourites tab shows live availability. | M |
| FR-31 | Vehicle garage: add/edit/delete vehicles (make, model, nickname, battery kWh, connector types), mark one as primary. | M |
| FR-32 | Favourites and vehicles are available offline (last synced copy). | S |
| FR-33 | Quick-pick list of common EV models in India that pre-fills connector types. | C |

### E5 — Reviews & Issue reporting

| ID | Requirement | Pri |
|---|---|---|
| FR-40 | Signed-in drivers rate a station 1–5 with optional comment (≤ 1,000 chars), connector used and "charged successfully?" flag. One active review per driver per station; resubmitting updates it. Station `rating` summary updates. | M |
| FR-41 | **Report an issue** by category (`ISSUE_CATEGORIES`), optional connector and description; the report lands in the vendor's issue inbox with status `OPEN`. | M |
| FR-42 | **Report a review** as abusive/spam/off-topic; reported reviews enter an admin moderation queue (store UGC policy). | M |
| FR-43 | Basic content safety: profanity list, link/phone-number stripping in review text, per-user rate limits. | S |
| FR-44 | Driver sees the status of their own issue reports (`OPEN` → `ACKNOWLEDGED` → `RESOLVED`). | C |

### E6 — Vendor onboarding & verification

| ID | Requirement | Pri |
|---|---|---|
| FR-50 | Vendor registration creates a `VENDOR_ADMIN` account and a vendor with brand name, legal name, tax id, website, support email & phone, brand colour, registered address; accepts terms version. | M |
| FR-51 | Tax-id validation: for `country = IN`, **GSTIN** format + checksum (15 chars); other countries free-text tax/VAT id. | M |
| FR-52 | New vendors start `PENDING`. While pending they can build **unpublished** stations but cannot publish (`VENDOR_NOT_APPROVED`). Status banner explains next steps and expected review time (≤ 2 business days). | M |
| FR-53 | Vendor sees approval, rejection (with `statusReason`) or suspension in-app; email notification in connected mode. | M |
| FR-54 | Rejected vendors can correct details and **resubmit** for review. | S |
| FR-55 | Vendor profile: edit support contacts, website, brand colour, logo. Legal name and tax id changes trigger re-verification. | S |

### E7 — Station management

| ID | Requirement | Pri |
|---|---|---|
| FR-60 | Create/edit station: name, description, address, **map pin picker** (or "use my location"), opening hours (24×7 or weekly periods incl. overnight), amenities, access type, parking fee & notes, phone, photos (camera/gallery, up to 10), connectors. | M |
| FR-61 | Connectors: add/edit/remove; type, power type (constrained by connector type), max kW, tariff, status; EVSE id auto-generated in OCPI style (`IN*XXX*E…`) and unique per vendor. | M |
| FR-62 | Publish/unpublish. Publishing requires an approved vendor and ≥ 1 connector; ≥ 1 photo is recommended (warning). | M |
| FR-63 | **Quick status update** for connectors from the vendor app (Available / In use / Out of service). | M |
| FR-64 | Delete station (soft delete; retained for audit and issue history). | S |
| FR-65 | Station list with search and per-station availability summary. | M |
| FR-66 | Photo uploads strip EXIF metadata (incl. GPS) and are resized/compressed client-side before upload. | S |

### E8 — Live availability & integrations

| ID | Requirement | Pri |
|---|---|---|
| FR-70 | **API keys**: create with label and scopes (`stations:read`, `stations:write`, `status:write`); the secret is shown **once** with copy button; list shows prefix, scopes, created, last used; revoke immediately. | M |
| FR-71 | **Status push**: machine-to-machine endpoint to update a connector's status by EVSE id using `X-API-Key` with `status:write`; idempotent; rejects updates for EVSEs owned by other vendors. | M |
| FR-72 | **Batch status push** (up to 500 EVSE updates per call) with per-item results. | S |
| FR-73 | Station read/upsert via API key (`stations:read` / `stations:write`) using the same DTOs as the app. | S |
| FR-74 | Public **OpenAPI** documentation and a sandbox (preview environment) for integration testing. | M |
| FR-75 | Every status change is stored as a status event (source = `VENDOR_PORTAL` / `INTEGRATION`, previous, new, timestamp) for analytics and dispute handling. | M |
| FR-76 | Status pushes with a client timestamp older than the stored `lastStatusAt` are ignored (out-of-order protection). | S |

### E9 — Vendor analytics & engagement

| ID | Requirement | Pri |
|---|---|---|
| FR-80 | **Dashboard**: stations (published/total), connectors by status, rating, 7-day utilisation %, open issues, and 7-day sessions / energy / revenue charts. Until session data exists (v2.0), sessions/energy/revenue are **estimated from occupancy** and labelled "estimated". | M |
| FR-81 | **Reviews inbox** with one public reply per review (editable). | M |
| FR-82 | **Issue inbox** filtered by status; acknowledge and resolve with optional note. | M |
| FR-83 | Driver-demand insight: count of views and navigations per station (last 7/30 days). | S |

### E10 — Platform admin

| ID | Requirement | Pri |
|---|---|---|
| FR-90 | **Verification queue** of `PENDING` vendors (oldest first) with all submitted details; approve, or reject with mandatory reason. | M |
| FR-91 | **Suspend / reinstate** an approved vendor with reason; suspension hides all its stations from driver search immediately. | M |
| FR-92 | Every admin and vendor-privileged action is written to an immutable **audit log** (actor, role, action, target, before/after, reason, timestamp, trace id). | M |
| FR-93 | Review moderation queue: hide/restore reported reviews. | S |
| FR-94 | Platform overview: counts of vendors by status, stations, connectors, drivers. | C |

### E11 — Settings, accessibility & localisation

| ID | Requirement | Pri |
|---|---|---|
| FR-100 | Appearance: System / Light / Dark. | M |
| FR-101 | Units (km / mi) and language selector (English at launch; framework ready for Hindi + regional languages). | S |
| FR-102 | Preferred navigation app. | S |
| FR-103 | Privacy centre: location permission status with deep link to OS settings, analytics opt-out, privacy policy, terms, "request my data" (DPDP right to access). | M |
| FR-104 | About: version, build number, environment; **DEMO** badge and "Reset demo data" in demo mode. | M |
| FR-105 | Accessibility: all interactive elements labelled for VoiceOver/TalkBack, dynamic type respected, reduce-motion respected, list alternative to every map interaction. | M |

## 8. Non-functional requirements

Reference mid-range Android device: 2022+ SoC in the Snapdragon 6-series / Dimensity 7000-series class, 4–6 GB RAM,
Android 13+, on a 4G connection (≈ 10 Mbps, 80 ms RTT).

### 8.1 Performance

| ID | Requirement | Budget |
|---|---|---|
| NFR-01 | Cold start → interactive map with cached results | **< 2.5 s p75** on reference Android; < 1.5 s on iPhone 12 or newer |
| NFR-02 | Map pan/zoom smoothness with ≤ 5,000 stations in source | **60 fps**, < 5 % janky frames; clustering on native/GPU layer, no React marker views |
| NFR-03 | Search API latency (server-side, radius ≤ 50 km, 200 rps) | **p95 < 300 ms**, p99 < 800 ms; radius 200 km p95 < 500 ms |
| NFR-04 | Status push API latency | p95 < 150 ms |
| NFR-05 | Status propagation: CPO push accepted → visible to a driver viewing the station | ≤ 60 s p95 (pull-based in v1.0) |
| NFR-06 | Station details open (cached preview → full details) | < 400 ms perceived (render preview data instantly, hydrate) |
| NFR-07 | Search payload, 50 results, gzip | ≤ 150 KB; station photos served as resized WebP thumbnails ≤ 60 KB |
| NFR-08 | App download size (per-ABI, from Play) | ≤ 50 MB; preview universal APK exempt |
| NFR-09 | Memory during map use on reference device | < 300 MB RSS, no OOM in 30-min soak |

### 8.2 Reliability & availability

| ID | Requirement |
|---|---|
| NFR-10 | **99.9 %** monthly availability for driver read APIs and status ingestion (≈ 43 min error budget/month); 99.5 % for admin APIs. |
| NFR-11 | RPO ≤ 5 min (point-in-time recovery), RTO ≤ 1 h; restore tested quarterly. |
| NFR-12 | Crash-free sessions ≥ **99.5 %** to GA; target ≥ 99.8 %. ANR rate < 0.47 % (Play bad-behaviour threshold). |
| NFR-13 | Graceful degradation: if the API is unreachable the app shows cached results with an "as of" time and never a blank map. |

### 8.3 Security

| ID | Requirement |
|---|---|
| NFR-20 | Mobile conforms to **OWASP MASVS** (L1 baseline + L2 storage/auth controls); API to **OWASP ASVS L2**. |
| NFR-21 | TLS 1.2+ everywhere (1.3 preferred), HSTS on public endpoints. |
| NFR-22 | Passwords hashed with **Argon2id**; login throttled; generic error messages (no account enumeration). |
| NFR-23 | Access JWT lifetime 15 min; refresh token 30 days, **rotated on every use with reuse detection** (reuse revokes the whole token family). |
| NFR-24 | API keys: high-entropy, prefixed (`ecx_live_…`), stored only as hashes, scoped, revocable, `lastUsedAt` tracked. |
| NFR-25 | Rate limiting per IP, per user and per API key (see [system architecture § Security](../architecture/system-architecture.md#8-security-architecture)). |
| NFR-26 | Strict RBAC + **tenant isolation**: a vendor can only read/write its own stations, connectors, keys, reviews-replies and issues. |
| NFR-27 | Audit log immutable (append-only), retained ≥ 1 year (≥ 180 days is the CERT-In floor). |
| NFR-28 | Secrets never in the app binary or repo; tokens only in Keychain/Keystore (`expo-secure-store`); CI runs dependency, secret and SAST scans; third-party penetration test before GA. |

### 8.4 Privacy

| ID | Requirement |
|---|---|
| NFR-30 | **Foreground-only** location ("while using the app"); background location is blocked in the Android manifest. |
| NFR-31 | Data minimisation: search centres are not persisted server-side; logs truncate coordinates to 3 decimals (≈ 110 m); analytics use geohash-5 (≈ 5 km). |
| NFR-32 | Account deletion completes within 30 days (backups age out within 35 days). |
| NFR-33 | Personal data stored in an India cloud region; processors under DPA. |
| NFR-34 | No third-party advertising SDKs; no cross-app tracking (no ATT prompt needed). |

### 8.5 Accessibility

| ID | Requirement |
|---|---|
| NFR-40 | Conform to **WCAG 2.2 Level AA** (as applied to native apps) — see [compliance § 7](./compliance-privacy-security.md#7-accessibility-commitments). |
| NFR-41 | Touch targets ≥ 44×44 pt; text contrast ≥ 4.5:1, UI components ≥ 3:1, in both themes. |
| NFR-42 | Status never conveyed by colour alone (icon + label from shared enum metadata). |
| NFR-43 | Dynamic type up to 200 % without loss of content; no fixed-height text containers. |
| NFR-44 | Every map task is achievable without dragging (WCAG 2.5.7): list view, zoom buttons, recenter, search. |

### 8.6 Offline behaviour

| ID | Requirement |
|---|---|
| NFR-50 | Last successful search results and viewed station details are persisted for **24 h** and shown offline with an "as of" timestamp. |
| NFR-51 | Favourites and vehicles are readable offline. |
| NFR-52 | Writes (reviews, reports, station edits) require connectivity in v1.0; the UI disables them with a clear offline message — no silent loss. |
| NFR-53 | Map tiles previously viewed are served from the MapLibre ambient cache when offline. |

### 8.7 Localisation

| ID | Requirement |
|---|---|
| NFR-60 | 100 % of user-facing strings externalised in i18next namespaces; English (en-IN) at launch. |
| NFR-61 | Locale-aware formatting: currency (₹ with Indian digit grouping), numbers, distance (km/mi), dates and 12/24-h time. |
| NFR-62 | Layouts use logical start/end and tolerate +40 % string expansion (pseudo-locale tested). |
| NFR-63 | Multi-currency data model (ISO 4217 per tariff); never assume INR in logic. |

### 8.8 Maintainability, observability & compatibility

| ID | Requirement |
|---|---|
| NFR-70 | TypeScript strict, no `any`; shared domain contract is the single source of truth. |
| NFR-71 | Structured JSON logs with request/trace id; OpenTelemetry-compatible tracing; `/health` liveness + readiness. |
| NFR-72 | API versioned (`/v1`); breaking changes only in a new major with ≥ 6 months deprecation and `Sunset` headers. |
| NFR-73 | Coverage: shared ≥ 90 %, API services ≥ 75 %, mobile hooks/stores/adapters ≥ 70 %. |
| NFR-74 | Supports the minimum iOS and Android versions of Expo SDK 58; phones primary, tablets supported. |

## 9. Assumptions

| ID | Assumption | Validation |
|---|---|---|
| A1 | Drivers will trust vendor-entered data more when it shows a verified badge and last-updated time. | Beta survey; issue-report rate by verified vs unverified |
| A2 | A meaningful share of CPOs can push status from their CSMS with a simple REST call before they adopt OCPI. | 10 design-partner CPO interviews |
| A3 | Vendors enter tariffs **inclusive of applicable taxes**; the app labels prices "incl. taxes". | Vendor terms; spot audits |
| A4 | Free, keyless OpenFreeMap tiles meet v1.0 quality and availability; self-hosting is possible if needed. | Load test; fallback style URL via `EXPO_PUBLIC_MAP_STYLE_URL` |
| A5 | Navigation hand-off covers > 95 % of driver needs in v1.0 (no in-app routing). | Navigation-start rate; feedback |
| A6 | Stations operate in the same time zone as the evaluator (single-time-zone India launch). | Must change before multi-country (see data-model gaps) |

## 10. Dependencies

| Dependency | Used for | Risk if unavailable | Mitigation |
|---|---|---|---|
| OpenFreeMap tiles | Base map | Map blank | Cached tiles; style URL override; self-host OpenMapTiles |
| Google Maps / Apple Maps apps | Navigation hand-off | Can't navigate | Fallback to `geo:` URI / browser maps URL |
| Transactional email provider | Verification, password reset | Delayed emails | Queue with retry; in-app status as source of truth |
| Cloud provider (India region) | API, DB, storage | Outage | Multi-AZ; DR region; status page |
| Apple App Store / Google Play | Distribution | Release delay | Early submission; policy checklist |
| CPO data / APIs | Station and status supply | Stale data | Freshness labels; crowd issue reports; manual status |

## 11. Risks and mitigations

| ID | Risk | L | I | Mitigation |
|---|---|---|---|---|
| R1 | **Cold-start supply**: too few listed stations → drivers churn. | H | H | Founding-partner programme (free Growth tier), concierge onboarding of top CPOs, bulk import in v1.1, "claim your listing" flow. |
| R2 | **Stale / wrong status** destroys trust ("app said available, it was broken"). | H | H | Freshness labels (FR-25), status push API, crowd issue reports, vendor issue SLAs, freshness KPI per vendor. |
| R3 | Large CPOs see aggregator as competitor and refuse to list. | M | H | Neutral ranking policy (no paid re-ordering of organic results), brand colours/logos, demand analytics as value back to CPO. |
| R4 | Fraudulent vendors / fake stations. | M | H | GSTIN validation, manual verification, suspension, audit, issue signals. |
| R5 | Review abuse (competitor bombing, spam). | M | M | One review per driver/station, rate limits, report & moderation, "charged successfully" signal. |
| R6 | Map tile provider outage or policy change. | L | H | Style URL is configuration; self-host path documented in [ADR-002](../architecture/decisions.md#adr-002--maplibre--openfreemap-instead-of-google-maps-sdk). |
| R7 | Store rejection (location rationale, account deletion, UGC). | M | M | [Store checklist](./release-and-qa-plan.md#7-store-submission-checklist) reviewed before every submission. |
| R8 | DPDP compliance gaps as Rules phase in. | M | H | Privacy-by-design, consent records, DPO-equivalent owner, counsel review ([compliance](./compliance-privacy-security.md)). |
| R9 | 2W/3W segment needs connectors and swapping not modelled in v1.0 (e.g. LECCS, proprietary). | H | M | Additive enum change planned for v1.1; research swapping in v1.5. |
| R10 | Performance on low-end Android (map + clustering). | M | H | Native clustering, perf budgets in CI, low-end device in the matrix. |

## 12. Success metrics

Full definitions and event taxonomy: [metrics-and-analytics.md](./metrics-and-analytics.md).

| Metric | Definition (short) | 90-day post-GA target *(hypothesis)* |
|---|---|---|
| **North star — Weekly Qualified Navigations (WQN)** | Navigation hand-offs to a published, verified station that was *Available* at hand-off; deduped per driver × station × 24 h | Grow week-over-week ≥ 10 % for 8 consecutive weeks |
| Discovery → navigation conversion | Sessions with a search that end in a navigation start | ≥ 25 % |
| Search success rate | Searches returning ≥ 1 result followed by a station view | ≥ 70 % |
| Verified vendors / published stations | Count | 50 vendors / 2,000 stations *(estimate)* |
| Live-status coverage | % of published connectors with status updated in the last 15 min | ≥ 40 % |
| Vendor time-to-verify | Submission → decision, p90 | ≤ 2 business days |
| Quality guardrail | Issue reports per 1,000 qualified navigations | Decreasing month-over-month |
| Reliability | Crash-free sessions / API availability | ≥ 99.5 % / ≥ 99.9 % |
| Store rating | Play + App Store average | ≥ 4.4 |

## 13. Open questions

| # | Question | Owner | Due |
|---|---|---|---|
| Q1 | Should unverified, crowd-sourced station listings be shown in v1.0 (`isVerified = false`) or only vendor-verified data? *Current decision: vendor-listed only; crowd listings with "claim" flow in v1.1.* | PM | Jan 2027 |
| Q2 | Do we expose vendor-reported revenue in the dashboard before session data exists? *Current decision: estimate + label.* | PM + Vendor success | Jan 2027 |
| Q3 | Minimum review age / verification to prevent bombing (e.g. must have navigated to the station)? | T&S | v1.1 |
| Q4 | Station time-zone field before first non-IST market. | Architecture | v1.5 |
