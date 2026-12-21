# eChargeX — Mobile Architecture

> One React Native codebase for iOS and Android (Expo SDK 58 · React Native 0.88 · React 19.3 · New Architecture ·
> Hermes). Conventions are binding via [AGENTS.md](../../AGENTS.md); this document explains the *why* and the shape.

## 1. Layering

```mermaid
flowchart TB
  R["<b>Routes</b> — src/app (expo-router)<br/>thin files: params, layout, guards"]
  S["<b>Screens</b> — src/features/*/screens<br/>compose a page, own loading/empty/error/offline states"]
  C["<b>Feature components</b> — src/features/*/components<br/>StationCard, ConnectorRow, StationMap…"]
  UI["<b>Design system</b> — src/components/ui<br/>Text, Button, Card, Chip, Banner, ErrorState…<br/>+ theme tokens (src/theme)"]
  H["<b>Hooks</b> — src/api/hooks (TanStack Query)<br/>useStationSearch, useStation, useFavorites…"]
  ST["<b>Client stores</b> — src/stores (zustand)<br/>session, filters, preferences, location, toast"]
  A["<b>API adapter</b> — src/api/client.ts<br/>EChargeXApi interface"]
  M["<b>mock</b> — src/api/mock<br/>on-device demo backend"]
  HT["<b>http</b> — src/api/http<br/>REST client for /v1"]
  SV["<b>Services</b> — src/services<br/>logger, analytics, secureStorage, directions, haptics"]
  R --> S --> C --> UI
  S --> H
  C --> H
  S --> ST
  H --> A
  A --> M
  A --> HT
  A -. auth bridge .-> ST
  S --> SV
```

| Rule | Rationale |
|---|---|
| Route files stay thin; screens live in `src/features` | expo-router treats every file in `src/app` as a route; keeping logic out makes screens testable and reusable across role stacks |
| Screens never call the adapter directly — only hooks | One place for caching, retries, invalidation and query keys |
| Feature code uses only design-system components and `useTheme()` tokens | Consistent light/dark theming, accessibility and spacing; no hard-coded colours or sizes |
| Adapter selected once at startup by `EXPO_PUBLIC_API_MODE` | Mock and HTTP implement the **same `EChargeXApi` interface**; switching backends needs no UI change |
| Shared domain types from `@echargex/shared` everywhere | No forked models between app, mock and API |

## 2. Folder structure

```text
apps/mobile/
├── app.config.ts              # variants (development | preview | production), permissions, plugins
└── src/
    ├── app/                   # expo-router routes ONLY
    │   ├── _layout.tsx        # providers, fonts, splash, error boundary, role redirect
    │   ├── index.tsx          # entry redirect: onboarding → role home
    │   ├── onboarding.tsx
    │   ├── (auth)/            # sign-in, sign-up, forgot-password
    │   ├── (driver)/          # tabs: explore, favorites, profile
    │   ├── station/[id].tsx   # station details (deep-linkable)
    │   ├── account/           # settings, vehicles, vehicle-form, edit-profile, legal, about, diagnostics
    │   ├── vendor/            # vendor portal stack (dashboard, stations, editor, reviews, issues, api-keys, profile)
    │   └── admin/             # verification queue, vendor detail, stats
    ├── components/
    │   ├── ui/                # design system primitives
    │   └── system/            # AppErrorBoundary, OfflineNotice
    ├── features/              # vertical slices: auth, onboarding, driver, map, station, account, vendor, admin
    │   └── <feature>/{screens,components,schemas.ts,…}
    ├── api/
    │   ├── types.ts           # EChargeXApi contract (+ AuthBridge)
    │   ├── client.ts          # getApi(): mock | http singleton
    │   ├── errors.ts          # ApiError + user-facing messages
    │   ├── hooks/             # TanStack Query hooks + queryKeys.ts
    │   ├── mock/              # on-device backend
    │   └── http/              # fetch client, auth refresh, error envelope parsing
    ├── stores/                # zustand: session, filters, preferences, location, toast (+ storage adapter)
    ├── providers/             # AppProviders, queryClient (persisted)
    ├── theme/                 # tokens, ThemeProvider, useTheme
    ├── i18n/                  # i18next init + locales/en/<namespace>.json
    ├── services/              # logger, analytics, secureStorage, directions, haptics
    ├── config/env.ts          # typed EXPO_PUBLIC_* config
    ├── assets/                # bundled images (bundle://station-01…12 resolver)
    └── utils/                 # formatters (currency, distance, time) with tests
```

## 3. Navigation & role model

```mermaid
flowchart LR
  start([App start]) --> hyd{Session hydrated?}
  hyd -- no --> splash[Splash]
  hyd -- yes --> onb{Onboarding done?}
  onb -- no --> O[onboarding]
  onb -- yes --> role{Role}
  role -- guest / DRIVER --> D["(driver) tabs<br/>explore · favorites · profile"]
  role -- VENDOR_ADMIN --> V[vendor portal]
  role -- PLATFORM_ADMIN --> AD[admin console]
  D --> SD["station/[id]"]
  V -. driver view .-> D
  AD -. driver view .-> D
  D -- gated action --> AU["(auth) sign-in → resume action"]
```

- **Guards**: `useRequireAuth()` wraps gated actions (favourite, review, report, vehicles) and returns the user to the original action after sign-in (`features/auth/redirect.ts`).
- **Role stacks** are separate layouts; a layout redirects away if the session role doesn't match (defence in depth — the API enforces RBAC regardless).
- **Deep links**: scheme `echargex://` (e.g. `echargex://station/{id}`); ids are validated before fetching.

## 4. State management

| State kind | Tool | Persistence | Examples |
|---|---|---|---|
| **Server state** | TanStack Query v5 | AsyncStorage persister (`ecx.query-cache`, `maxAge` 24 h, buster `v1`) — **only public discovery queries** (`stations`, `vendors`) are dehydrated | Search results, station details, reviews, favourites, vendor dashboard |
| **Session** | zustand `session` | User profile → AsyncStorage; **tokens → SecureStore** (Keychain / Keystore) | `user`, `tokens`, `hydrated` |
| **Client UI state** | zustand stores | AsyncStorage (selected stores) | `filters` (incl. active-filter count), `preferences` (theme, units, nav app), `location` (permission, last fix), `toast` |
| **Forms** | react-hook-form + zod v4 | None (vendor station draft autosave: roadmap) | Sign-up, vendor wizard, station editor, review |
| **Ephemeral** | React state / refs | None | Sheet open, map camera (ref, not state) |

**Query conventions** (`src/api/hooks/queryKeys.ts`): hierarchical keys (`['stations','search',q]`,
`['stations','detail',id]`, `['me','favorites','ids']`, `['vendorPortal','dashboard']`, `['admin','vendors',status]`)
so mutations invalidate by prefix. Coordinates in keys are **rounded to ~100 m** so GPS jitter doesn't create new
cache entries (better hit rate and less precise location retained on disk).

| Query | `staleTime` | Refetch |
|---|---|---|
| Station search | 30 s (default) | On focus; ≤ 60 s interval while the explore screen is focused |
| Station details | 15–30 s | 30 s interval while focused |
| Favourites | 30 s | On focus |
| Vendor dashboard / inbox | 60 s | On focus, after mutations |
| Enum metadata | — | Bundled in `@echargex/shared`; never fetched |

Retries: up to 2 for network/5xx; **never for 4xx**; mutations don't retry automatically. Optimistic updates for
favourites and connector status toggles with rollback on error.

## 5. API adapters

```mermaid
classDiagram
  class EChargeXApi {
    <<interface>>
    mode : ApiMode
    auth
    stations
    vendors
    me
    vendorPortal
    admin
    demo
  }
  class HttpApi {
    baseUrl
    fetch with timeout
    single-flight refresh
    parse ApiErrorBody
  }
  class MockApi {
    seeded dataset
    AsyncStorage persistence
    simulated latency
    same validation and errors
  }
  class AuthBridge {
    getAccessToken()
    getRefreshToken()
    onTokensRefreshed()
    onSessionExpired()
  }
  EChargeXApi <|.. HttpApi
  EChargeXApi <|.. MockApi
  HttpApi --> AuthBridge
  MockApi --> AuthBridge
```

### 5.1 HTTP adapter

- `fetch` with per-request timeout → `ApiError('TIMEOUT')`; no connectivity → `ApiError('NETWORK')`.
- Adds `Authorization: Bearer` from the session store via the **AuthBridge** (keeps the adapter free of React/zustand imports).
- On `401 UNAUTHENTICATED`: one **single-flight** refresh shared by concurrent requests, then replay; on refresh failure → `onSessionExpired()` clears the session.
- Parses the RFC 7807-style `ApiErrorBody` into `ApiError { code, status, fieldErrors, traceId }`.

### 5.2 Mock adapter (demo mode)

| Aspect | Behaviour |
|---|---|
| Data | `createSeedDataset({ seed: 42 })` from `@echargex/shared` (fictional vendors, stations, reviews, demo users) **plus** `generateStationsAround(userLocation, n, seed, vendors)` so "near me" works wherever the tester is |
| Persistence | AsyncStorage — vendor edits, reviews, favourites survive restarts; *Reset demo data* in Settings |
| Fidelity | Same validation rules, RBAC, vendor status rules (`VENDOR_NOT_APPROVED`), pagination and error codes as the API; simulated latency (`EXPO_PUBLIC_MOCK_LATENCY_MS`, default 350 ms) so loading states are exercised |
| Search | Bounding-box pre-filter + haversine (`geo.ts`), availability via `summarizeAvailability`, opening hours via `isOpenAt` — the same functions the API mirrors |
| Accounts | `driver@echargex.demo`, `vendor@echargex.demo`, `admin@echargex.demo` |
| Guardrails | DEMO badge visible; analytics tagged `api_mode=mock` and excluded from KPIs |

An **adapter parity test suite** runs the same scenarios against mock and HTTP (against a seeded API) so demo
behaviour can't drift from production behaviour.

## 6. Offline strategy

```mermaid
flowchart LR
  NI[NetInfo] --> OM[TanStack onlineManager]
  AS[AppState] --> FM[TanStack focusManager]
  OM --> Q[Queries pause when offline<br/>resume and refetch on reconnect]
  P[(Persisted cache<br/>stations, vendors · 24 h)] --> Q
  Q --> UI[Screens show cached data + 'as of' time]
  OM --> B[OfflineNotice banner]
  UI --> W{Write action?}
  W -- offline --> X[Disabled with clear message<br/>no silent queue in v1.0]
```

| Capability offline | v1.0 |
|---|---|
| Last search results & viewed stations | ✓ (≤ 24 h, labelled) |
| Base map | ✓ previously viewed tiles via MapLibre's ambient cache |
| Favourites list | ✓ last synced (station data via persisted `stations` queries) |
| Navigation hand-off | ✓ (coordinates are local) |
| Reviews, reports, vendor edits, sign-in | ✗ — blocked with explanation; queued mutations are a v1.1+ candidate |

Private data (profile, vendor portal, admin, API keys) is **never persisted** in the query cache
(`shouldDehydrateQuery` allow-list), so a lost device leaks no business data from the cache.

## 7. Maps

| Topic | Approach |
|---|---|
| Engine | `@maplibre/maplibre-react-native` 11 (native GL rendering) |
| Tiles | OpenFreeMap style URL (`EXPO_PUBLIC_MAP_STYLE_URL`, dark variant `EXPO_PUBLIC_MAP_STYLE_URL_DARK`); keyless; replaceable by self-hosted tiles |
| Station layer | One GeoJSON source built from search results (`features/map/stationFeatures.ts`) with **native clustering**; circle + symbol layers styled by `availability` property — no React marker views (keeps 60 fps with thousands of points) |
| Data → map | Feature collection memoised by result identity; camera kept in a ref; filter changes swap the source data, not the map component |
| Interaction | Cluster tap → zoom to expansion; pin tap → preview card; *Search this area* when the camera moves away; zoom/recenter buttons (no-drag alternative, WCAG 2.5.7) |
| Accessibility | The list view is the accessible equivalent of the map; pins expose labels where the platform supports it |
| Navigation | `services/directions.ts`: Android `google.navigation:` → `geo:` → web; iOS Apple Maps → Google Maps → web; emits `navigation_started` |

## 8. Theming & design system

- **Tokens** (`src/theme/tokens.ts`): semantic colours (background, surface, text, primary, border, and status tones `success` / `warning` / `danger` / `info` / `neutral` that map 1:1 to `tone` in the shared enum metadata), spacing scale, radii, typography scale, elevation.
- **Modes**: system / light / dark from `preferences` store; map style switches with the theme.
- **Vendor brand colour** is used only as an accent (pin ring, badge) and is contrast-checked against the theme (`useVendorColors`) so arbitrary vendor colours never break legibility.
- **Accessibility built into primitives**: 44×44 minimum touch targets, `accessibilityRole/Label/State` props required on touchables, `Text` respects font scale, status components always render icon + label.

## 9. Internationalisation

| Topic | Approach |
|---|---|
| Library | i18next + react-i18next, initialised in `src/i18n`; device locale via `expo-localization` |
| Namespaces | One JSON per feature: `common`, `onboarding`, `auth`, `driver`, `station`, `vendor`, `account`, `admin` (lazy-loadable as languages grow) |
| Formatting | `utils/format.ts` with `Intl` — currency by ISO 4217 code from the tariff (₹ with en-IN grouping), distance km/mi, relative time ("updated 3 min ago"), 12/24 h per locale |
| Enums | Shared `*_META.label` is the English fallback; translated labels keyed by enum value in namespaces |
| Readiness | Pseudo-locale testing for +40 % expansion; logical `start`/`end` styles for future RTL |

## 10. Error handling

| `ApiError.code` | UX |
|---|---|
| `VALIDATION_FAILED` | Map `fieldErrors` onto react-hook-form fields (`setError`); summary toast if no field matches |
| `UNAUTHENTICATED` | Silent refresh once; else sign-out → sign-in with return path |
| `FORBIDDEN` | Toast + navigate to role home |
| `NOT_FOUND` | `ErrorState` ("This station is no longer available") with *Find nearby chargers* |
| `CONFLICT` | Inline message (e.g. email already registered, duplicate EVSE id) |
| `RATE_LIMITED` | Toast "Too many attempts — try again shortly" |
| `VENDOR_NOT_APPROVED` | Banner explaining verification status; publish controls disabled |
| `NETWORK` / `TIMEOUT` | Offline banner; cached data; retry affordance |
| `INTERNAL` | `ErrorState` with *Try again*; `traceId` visible under *Details* for support |

- **Boundaries**: `AppErrorBoundary` at root and per role stack; a render crash shows a recover screen instead of a white screen.
- **Logging**: `services/logger.ts` (levels, scoped tags, redaction of tokens/emails/coordinates); in production forwards warnings/errors to crash reporting (v1.1). Errors are never swallowed silently.
- **Diagnostics**: `account/diagnostics` shows version, variant, API mode and base URL for support.

## 11. Performance practices

| Area | Practice |
|---|---|
| Startup | Hermes + New Architecture; keep splash until session hydration and persisted cache restore (bounded); defer non-critical work (analytics flush, image prefetch) until after first frame; vendor/admin stacks loaded only for those roles |
| Rendering | zustand selectors (subscribe to slices), `React.memo` list rows and cards, stable callbacks; no map re-render on unrelated state |
| Lists | Virtualised `FlatList`, stable `keyExtractor`, tuned `windowSize`/`initialNumToRender`, no inline heavy closures |
| Images | `expo-image` with memory+disk caching, placeholders, CDN thumbnails sized to the view |
| Animations | Reanimated 4 worklets on the UI thread; honour reduce-motion (`useReducedMotion`) |
| Network | Debounced text search (300 ms), coordinate rounding for cache hits, `keepPreviousData` while filters change, gzip responses |
| Budgets | Cold start < 2.5 s p75, 60 fps map, < 300 MB RSS ([PRD § 8](../product/PRD.md#8-non-functional-requirements)) |

## 12. Security on device

- Tokens only in `expo-secure-store`; profile (non-secret) in AsyncStorage; logout wipes both and clears the query cache.
- API-key secrets are shown once and copied via `expo-clipboard`; never persisted, logged or cached.
- `EXPO_PUBLIC_*` values are public by definition — no secrets in config; optional Google Places key would be restricted by app signature/bundle id.
- No background location; location used only in foreground and rounded before caching.
- Release builds: no dev menu, no verbose logs; certificate pinning and jailbreak/root signals evaluated for v1.1.

## 13. Testing pyramid (mobile)

| Layer | What | Tooling | Share |
|---|---|---|---|
| Unit | Formatters, `filtersToQuery`, stores, zod schemas, error mapping, mock adapter rules, map feature building | jest-expo | ~65 % |
| Component / integration | UI kit a11y props; screens with a real `QueryClient` + mock adapter (`setApiForTesting`); loading/empty/error/offline states | @testing-library/react-native | ~25 % |
| E2E | Critical journeys R1–R12 ([release plan § 4.6](../product/release-and-qa-plan.md#46-critical-path-regression-suite-release-blocking)) on emulator/simulator | Maestro-style flows *(to be added)* | ~10 % |

Tests live next to code as `*.test.ts(x)`; CI runs `tsc --noEmit`, ESLint and Jest on every PR.

## 14. Build variants

| `APP_VARIANT` | App id | Name | Default API mode | Use |
|---|---|---|---|---|
| `development` | `com.echargex.app.dev` | eChargeX (Dev) | mock / http (local) | Engineers; installs side-by-side |
| `preview` *(default)* | `com.echargex.app` | eChargeX | **mock** | Preview APK, QA, demos, store review |
| `production` | `com.echargex.app` | eChargeX | http | Store releases |

APK: `scripts/build-android-apk.sh` (shared build → `expo prebuild --clean` → Gradle `assembleRelease` →
`dist/eChargeX-<version>-<build>-<variant>.apk` + SHA-256). AAB for Play: `scripts/build-android-aab.sh`.
