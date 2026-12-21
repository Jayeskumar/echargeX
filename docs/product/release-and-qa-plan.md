# eChargeX — Release & QA Plan

> How eChargeX gets from a merged PR to users' phones safely. Applies to the mobile app (`apps/mobile`) and the API
> (`apps/api`). Build mechanics: `scripts/build-android-apk.sh`, `scripts/build-android-aab.sh`
> (see `docs/operations/` for details).

## 1. Environments

| Environment | Mobile build | `APP_VARIANT` / app id | API mode | Backend & data | Purpose | Access |
|---|---|---|---|---|---|---|
| **Local** | Dev client / Metro | `development` · `com.echargex.app.dev` | `mock` or `http` → `http://10.0.2.2:3000/v1` | Docker Compose Postgres/PostGIS, seed data | Development | Engineers |
| **Dev** | Internal APK per merge to `main` | `development` · `com.echargex.app.dev` | `http` | `api-dev`, seed reset nightly | Integration, feature QA | Team |
| **Preview** | Preview APK / TestFlight | `preview` · `com.echargex.app` | **`mock`** (demo APK) **or** `http` → staging | Staging API (prod-like infra, synthetic + anonymised data); integration **sandbox** for CPOs | QA regression, UAT, beta, store review, partner demos | Team, beta users, design-partner CPOs |
| **Production** | Play Store / App Store | `production` · `com.echargex.app` | `http` | Production API (India region) | Live users | Public |

Rules: production data never flows to lower environments; sandbox API keys (`ecx_test_…`) cannot authenticate in
production; the **DEMO** badge is visible whenever `EXPO_PUBLIC_API_MODE=mock`.

## 2. Versioning & build identity

| Item | Rule |
|---|---|
| App version | SemVer `MAJOR.MINOR.PATCH` (`1.0.0` at GA) in `app.config.ts` |
| Build number | Monotonic `APP_BUILD_NUMBER` → Android `versionCode`, iOS `buildNumber` |
| Artefact name | `eChargeX-<version>-<build>-<variant>.apk` with `.sha256` |
| API version | URL major (`/v1`); `info.version` in OpenAPI follows SemVer; breaking change = new major |
| Compatibility | API must support the **two latest app minor versions**; a minimum-supported-version check prompts upgrades |

## 3. Release train

```mermaid
gantt
  title Two-week mobile release train
  dateFormat YYYY-MM-DD
  axisFormat %a %d
  section Sprint
  Build features (trunk, feature flags) :a1, 2027-01-04, 8d
  Release branch cut (Wed wk2)          :milestone, 2027-01-13, 0d
  section Stabilise
  Regression + a11y + perf on preview   :a2, 2027-01-13, 3d
  Go / no-go                            :milestone, 2027-01-15, 0d
  section Ship
  Store submission                      :a3, 2027-01-15, 2d
  Staged rollout 10 to 100 percent      :a4, 2027-01-18, 7d
```

| Track | Cadence | Mechanism |
|---|---|---|
| **Mobile** | Every 2 weeks | Trunk-based development, short-lived branches, release branch cut Wednesday of week 2; staged rollout |
| **Mobile hotfix** | As needed | Cherry-pick to release branch → expedited review; OTA JS updates planned for v1.1 (expo-updates not yet in v1.0) |
| **API** | Continuous to dev; daily to staging; production twice weekly (or on demand with approval) | Container image promoted unchanged across environments; blue/green or rolling with health checks |
| **DB migrations** | With API releases | Drizzle migrations, **expand → migrate → contract** (never drop/rename in the same release that stops using a column) |

**Staged rollout gates (Android):** 10 % (24 h) → 25 % (48 h) → 50 % (48 h) → 100 %. Halt if crash-free < 99.5 %,
ANR > 0.47 %, a new top-5 crash appears, or API 5xx rate doubles. iOS uses 7-day phased release with the same gates.

## 4. QA strategy

### 4.1 Test pyramid

```mermaid
flowchart TB
  E2E["E2E — ~10 %: critical user journeys on emulator/device (preview APK, mock + staging)"]
  INT["Integration — ~25 %: API + real PostGIS (containers); RN screens with QueryClient + mock adapter"]
  UNIT["Unit — ~65 %: shared domain utils, stores, zod schemas, mappers, services"]
  E2E --> INT --> UNIT
```

| Level | Scope | Tooling | Gate |
|---|---|---|---|
| **Static** | Types, lint, formatting | `tsc --noEmit` (strict), ESLint, Prettier | Every PR |
| **Unit — shared** | `summarizeAvailability`, `isOpenAt` (incl. overnight), `haversineKm`, `boundingBox`, id utils, seed determinism | Jest | Every PR · coverage ≥ 90 % |
| **Unit — mobile** | Stores, `filtersToQuery`, formatters, error mapping, mock adapter behaviour | jest-expo | Every PR · ≥ 70 % |
| **Component** | UI kit and feature components: rendering, a11y props, states (loading/empty/error/offline) | @testing-library/react-native | Every PR |
| **Unit — API** | Services, guards (JWT, roles, API key scopes), mappers, DTO validation | Jest + Nest testing | Every PR · ≥ 75 % |
| **Integration — API** | Repositories and search against real PostgreSQL + PostGIS; migrations up from empty | Jest e2e config, containerised Postgres | Every PR |
| **Contract** | Shared types ↔ OpenAPI export; mock adapter ↔ HTTP adapter parity (same fixtures, same results) | OpenAPI diff, adapter parity suite | Every PR |
| **E2E — mobile** | Critical journeys (§ 4.6) | Maestro-style flows on Android emulator + iOS simulator *(tool to be added)* | Release branch |
| **Performance** | API load; app start, fps, memory | k6 (search at 200 rps, status push at 100 rps); Android profiling (Perfetto/macrobenchmark), RN perf monitor | Release branch + weekly |
| **Accessibility** | Labels/roles (automated), TalkBack & VoiceOver scripts, contrast checks for both themes, 200 % font scale | Component tests + manual | Release branch |
| **Security** | SAST, dependency & secret scan, API DAST, mobile binary scan, pen test | CI scanners; ZAP-style DAST; MobSF-style scan | PR (static) · release (dynamic) · pre-GA pen test |
| **Localisation** | Pseudo-locale (+40 % length, accents), en-IN number/currency formats | i18n test locale | Release branch |
| **Exploratory / field** | Real highway drive with weak 4G, approximate location, permission denial paths | Session-based testing charter | Each minor release |

### 4.2 Device & OS matrix

| Tier | Android | iOS | Why |
|---|---|---|---|
| **Low-end** | 3 GB RAM, entry-level SoC, Android 11–12 | iPhone SE (2nd/3rd gen) | Fleet drivers & 2W riders; perf floor |
| **Reference (budgets)** | Mid-range, 4–6 GB RAM, Snapdragon 6-class / Dimensity 7000-class, Android 13–14 | iPhone 12 / 13 | NFR budgets measured here |
| **High-end** | Recent Pixel / Galaxy S, latest Android | Latest iPhone, latest iOS | Latest OS behaviours (permissions, predictive back) |
| **Tablet** | 10–11" Android tablet | iPad (current) | `supportsTablet: true` |
| **OEM skins** | At least one Xiaomi/Redmi, Samsung, Vivo/Oppo device | — | Aggressive battery managers, permission UIs common in India |

Minimum OS versions follow Expo SDK 58 defaults; verify `minSdkVersion` / deployment target in each release build.

### 4.3 Accessibility test script (per release)

1. Complete *find → filter → details → navigate* with TalkBack and with VoiceOver, map **not** used (list only).
2. Repeat at 200 % font scale in dark mode; check no clipped or overlapping text.
3. Verify every status chip announces text, not just colour; check contrast of pins on both map styles.
4. Vendor: create a station with a screen reader (map pin picker has a "Use my location"/address alternative).
5. Reduce Motion on: no fly-to animation; sheets appear instantly.

### 4.4 Performance budgets verified each release

| Budget (PRD) | Method | Pass |
|---|---|---|
| Cold start < 2.5 s p75 (NFR-01) | 10 cold starts on reference Android, release build | p75 < 2.5 s |
| Map 60 fps (NFR-02) | Pan/zoom script over 5,000-station fixture, frame stats | < 5 % janky frames |
| Search p95 < 300 ms (NFR-03) | k6 at 200 rps against staging with production-like volume | p95 < 300 ms, errors < 0.1 % |
| Memory < 300 MB (NFR-09) | 30-min soak (map, list, details loop) | No OOM, RSS < 300 MB |
| Payload ≤ 150 KB (NFR-07) | Inspect search response, 50 results, gzip | ≤ 150 KB |

### 4.5 Test data

- **Seed dataset** from `@echargex/shared` (deterministic, PRNG seed 42) for unit, integration and demo; synthetic stations generated around any location for field tests in demo mode.
- **Demo accounts**: `driver@echargex.demo`, `vendor@echargex.demo`, `admin@echargex.demo` (password in AGENTS.md); used for store review on the preview build.
- No production personal data in any test environment.

### 4.6 Critical-path regression suite (release-blocking)

| # | Journey | Mode |
|---|---|---|
| R1 | Fresh install → onboarding → allow location → stations near me on map | mock + staging |
| R2 | Deny location → default city → text search → details | mock |
| R3 | Filters (CCS2, 50 kW+, Available now) → list sort by price → details → Navigate opens maps app | mock + staging |
| R4 | Guest taps Favourite → sign in → favourite saved → Favourites tab shows it offline (airplane mode) | mock + staging |
| R5 | Register driver → add vehicle → *Fits my vehicle* applied | mock + staging |
| R6 | Write review → rating updates; report issue → appears in vendor inbox | mock + staging |
| R7 | Register vendor → PENDING → create draft station → publish blocked | mock + staging |
| R8 | Admin approves vendor → vendor publishes → station visible to driver | mock + staging |
| R9 | Vendor creates API key → status push via sandbox → driver sees new status ≤ 60 s | staging |
| R10 | Token expiry → silent refresh; refresh reuse → forced sign-out | staging |
| R11 | Delete account → signed out → cannot sign in | mock + staging |
| R12 | Dark mode, 200 % font, TalkBack smoke on R1/R3 | mock |

## 5. Definition of Done

A story is **Done** when all of the following are true:

- [ ] Acceptance criteria met and demoed in **both** mock and HTTP modes (where applicable).
- [ ] Code follows AGENTS.md conventions: TypeScript strict, no `any`, design-system components and theme tokens only, strings in i18n namespaces, hooks for server state.
- [ ] Unit/component tests added; coverage thresholds hold; `tsc --noEmit` and lint pass in CI.
- [ ] Accessibility: roles/labels on touchables, 44×44 targets, dynamic type checked, status not colour-only.
- [ ] Light and dark themes verified; Android and iOS verified (simulator acceptable for non-native changes).
- [ ] Loading, empty, error and offline states implemented; errors logged via `logger`, user-facing via `ErrorState`/toast.
- [ ] Analytics events implemented per [taxonomy](./metrics-and-analytics.md#6-event-taxonomy) with no PII.
- [ ] API changes: DTO validation, RBAC/tenant checks, audit log for privileged actions, OpenAPI updated, migration reversible.
- [ ] Shared contract changes are additive and announced; `npm run build:shared` passes.
- [ ] Security review for auth, keys, uploads or personal data changes; no new high/critical findings.
- [ ] Docs updated (PRD/user stories if scope changed; ADR if an architectural decision was made).
- [ ] Peer-reviewed and merged; deployed to dev; QA sign-off on preview.

## 6. Beta programme

| Phase | When | Who | Channel | Exit criteria |
|---|---|---|---|---|
| **Internal dogfood** | Dec 2026 | Team + stakeholders | Preview APK (demo mode), TestFlight internal | All R1–R12 pass; no S1/S2 bugs |
| **Closed beta** | Jan–Feb 2027 | ~200 drivers (Bengaluru, one more metro, Bengaluru–Mysuru corridor) incl. 20 fleet drivers & 20 2W riders; 10 design-partner CPOs | Play closed testing, TestFlight external; staging API | Crash-free ≥ 99.5 %; SUS ≥ 75; discovery → navigation ≥ 20 %; ≥ 3 CPOs pushing live status |
| **Open beta** | Feb 2027 (optional, 2 weeks) | Public opt-in (Android) | Play open testing | Store vitals green; load test at 2× expected launch traffic |
| **GA** | Q1 2027 | Public (India) | Play production + App Store | Go/no-go checklist below |

Feedback loop: in-app *Send feedback* (Settings), weekly beta survey, bug triage twice weekly (S1 within 24 h),
design-partner sync fortnightly.

## 7. Store submission checklist

### 7.1 Google Play (Android)

- [ ] AAB built with `scripts/build-android-aab.sh`, signed with upload key; Play App Signing enabled.
- [ ] Targets the API level currently required by Play; `versionCode` incremented.
- [ ] Permissions: only coarse/fine location, camera, photos; **no background location** (blocked in manifest).
- [ ] **Data safety** form completed from the [data inventory](./compliance-privacy-security.md#4-data-inventory-and-retention).
- [ ] **Account deletion**: in-app path + public web URL declared.
- [ ] Privacy policy URL; content rating questionnaire (IARC); target audience 18+ (not designed for children).
- [ ] UGC: report-review flow and moderation policy described in review notes.
- [ ] App access: demo credentials provided for review.
- [ ] Store listing: title, short/long description, screenshots (phone + 7"/10" tablet), feature graphic, en-IN listing.
- [ ] Pre-launch report reviewed (crashes, accessibility warnings, security).
- [ ] Staged rollout configured (10 %).

### 7.2 Apple App Store (iOS)

- [ ] Archive built with current Xcode/SDK; `buildNumber` incremented.
- [ ] Purpose strings: location when-in-use, camera, photo library (present in `app.config.ts`).
- [ ] `ITSAppUsesNonExemptEncryption = false` (set).
- [ ] **Privacy nutrition labels** completed; **privacy manifest** includes required-reason API declarations for all SDKs.
- [ ] No App Tracking Transparency prompt (no tracking) — labels consistent with this.
- [ ] **In-app account deletion** reachable (5.1.1(v)).
- [ ] UGC safeguards per 1.2: report, moderation, contact info; block user (v1.1 — note in review notes if not yet live ⚠️).
- [ ] Demo account and review notes (how to see vendor/admin features, demo vs production behaviour).
- [ ] Screenshots: 6.9"/6.7" iPhone and 13" iPad; app preview optional.
- [ ] Phased release enabled.

### 7.3 Go / no-go (GA)

- [ ] All Must stories Done; open bugs: 0 S1, 0 S2, S3 triaged.
- [ ] NFR budgets met (§ 4.4); pen test closed (no critical/high).
- [ ] Compliance checklist complete ([compliance § 10](./compliance-privacy-security.md#10-pre-ga-compliance-checklist)).
- [ ] Production monitoring, alerting and on-call rota live; runbooks reviewed; status page live.
- [ ] Rollback plan rehearsed (API image rollback, DB restore drill, store halt).
- [ ] Support macros & FAQ ready; vendor success ready for onboarding volume.

## 8. Post-release monitoring

| Signal | Source | Alert threshold |
|---|---|---|
| Crash-free sessions | Store vitals / crash reporting | < 99.5 % (24 h) |
| ANR rate | Play vitals | > 0.47 % |
| API 5xx rate | Load balancer / API metrics | > 1 % for 5 min |
| Search p95 | API metrics | > 300 ms for 10 min |
| Status push failures | API metrics | > 2 % non-4xx failures for 10 min |
| Freshness | DB job | Live-status coverage drops > 20 % day-over-day |
| Error budget burn | SLO tooling | 2 % of monthly budget in 1 h (page) |

## 9. Incident response

### 9.1 Severity levels

| Sev | Definition | Examples | Response |
|---|---|---|---|
| **SEV1** | Core service down or data breach suspected | API unavailable; search failing for all; credential leak; cross-tenant data exposure | Page on-call immediately; ack ≤ 15 min; IC assigned; updates every 30 min |
| **SEV2** | Major degradation for many users | Status push failing; crash spike in new release; login failing for a platform | Ack ≤ 30 min; updates hourly |
| **SEV3** | Partial / workaround exists | One vendor's integration failing; slow dashboard | Next business day |
| **SEV4** | Minor | Cosmetic, docs | Backlog |

### 9.2 Process

```mermaid
flowchart LR
  A[Detect: alert, support, store review, CPO report] --> B[Triage and assign severity]
  B --> C[Incident Commander + Ops lead + Comms lead]
  C --> D[Mitigate: rollback, feature flag, halt rollout, revoke keys, scale]
  D --> E[Communicate: status page, in-app banner, vendor email]
  E --> F[Resolve and verify]
  F --> G[Blameless postmortem within 5 business days]
  B -. personal data involved .-> H[Privacy lead: DPDP Board and affected users notification]
  B -. reportable cyber incident .-> I[Security lead: CERT-In report within 6 h]
```

| Role | Responsibility |
|---|---|
| **Incident Commander** | Owns the incident, decisions and timeline |
| **Ops / Tech lead** | Diagnosis and mitigation |
| **Comms lead** | Status page, in-app banner, vendor and partner communication |
| **Privacy / Security lead** | Regulatory assessment and notifications (CERT-In, DPDP; GDPR 72 h when applicable) |

Mobile-specific levers: halt staged rollout, expedited fix release, server-side kill-switches for risky features
(e.g. disable reviews), minimum-supported-version prompt. Postmortems record timeline, impact (users, vendors,
error budget), root cause, and action items with owners and due dates.
