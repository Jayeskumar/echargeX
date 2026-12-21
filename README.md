# eChargeX ⚡

**One app for every EV charger.** eChargeX is a cross-vendor EV charging-station discovery platform.
Charging-point operators of any brand register their business and stations. Drivers find, compare and
navigate to chargers near them, with live availability, connector and power filters, prices, amenities and reviews.

| | |
|---|---|
| **Mobile** | React Native (Expo SDK 58, RN 0.88, React 19) with one TypeScript codebase for **Android and iOS** |
| **Maps** | MapLibre + OpenFreeMap vector tiles (open source, **no API key needed**), plus navigation hand-off to Google Maps or Apple Maps |
| **Backend** | NestJS REST API (`/v1`), PostgreSQL + PostGIS, Drizzle ORM, JWT with rotating refresh tokens, RBAC, vendor API keys, OpenAPI |
| **Shared** | `@echargex/shared`, an OCPI 2.2.1-aligned domain model, enum metadata, geo utilities and a deterministic seed dataset |

## Repository layout

```
apps/mobile        Expo app: driver experience, vendor portal, admin console (role-based, single app)
apps/api           NestJS API (standalone npm project) + Dockerfile + docker-compose (PostGIS)
packages/shared    Domain contract shared by mobile + API (zero runtime dependencies)
docs/product       PRD, personas & journeys, user stories, roadmap, metrics, compliance, release/QA plan
docs/architecture  System, mobile and data architecture, plus key decisions
docs/api           OpenAPI spec and vendor integration guide
docs/operations    Android/iOS build, environments & config, CI/CD
design             Brand guide, source SVGs, asset render scripts
scripts            Android SDK setup, APK/AAB build scripts
```

## Quick start

```bash
npm install                     # root: installs mobile + shared, builds shared
npm run mobile                  # Expo dev server (needs a development build; see docs/operations)
npm test && npm run typecheck   # mobile + shared quality gates
```

**Android APK** (needs JDK 17+ and the Android SDK; `scripts/setup-android-sdk.sh` installs it):

```bash
scripts/build-android-apk.sh    # → dist/eChargeX-<version>-<build>-preview.apk
```

**API** (needs PostgreSQL 16 with PostGIS, or Docker):

```bash
cd apps/api && cp .env.example .env && npm install
npm run db:migrate && npm run db:seed && npm run start:dev    # Swagger UI at http://localhost:3000/docs
# or: docker compose up
```

## Runtime modes

The preview APK runs in **demo mode** (`EXPO_PUBLIC_API_MODE=mock`). A complete on-device backend, seeded with
synthetic vendors, stations and reviews, persists your changes on the phone. It also generates demo stations around
your current location, so "near me" works wherever you test. To point the app at a deployed API, build with
`EXPO_PUBLIC_API_MODE=http EXPO_PUBLIC_API_BASE_URL=https://api.example.com/v1`.

Demo accounts (password `Demo@1234`):

| Role | Email |
|---|---|
| Driver | `driver@echargex.demo` |
| Vendor (approved operator) | `vendor@echargex.demo` |
| Vendor (pending verification) | `pending.vendor@echargex.demo` |
| Platform admin | `admin@echargex.demo` |

## Optional API keys

You don't need any keys to run the app. Optional integrations:

- `EXPO_PUBLIC_MAP_STYLE_URL` / `EXPO_PUBLIC_MAP_STYLE_URL_DARK`: any MapLibre style (for example MapTiler or Stadia, which need their own keys).
- `EXPO_PUBLIC_GOOGLE_PLACES_API_KEY`: planned Google Places address autocomplete (roadmap).

See [`docs/operations/environments-and-config.md`](docs/operations/environments-and-config.md).

## Documentation

Start with [`docs/product/README.md`](docs/product/README.md) for the product docs and [`AGENTS.md`](AGENTS.md) for engineering conventions.

All vendor names, stations, reviews and people in the demo data are fictional.
