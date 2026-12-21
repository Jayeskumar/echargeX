# eChargeX — Engineering Guide (read first)

eChargeX is a **cross-vendor EV charging station discovery platform**.
Charging-point operators (CPOs, "vendors") of any brand register their business and stations;
EV drivers use one app to find, filter and navigate to chargers near them.

## Repository layout

```
echargeX/
├── AGENTS.md                 ← this file (also symlinked as CLAUDE.md)
├── package.json              ← npm workspaces: apps/mobile, packages/shared
├── packages/shared/          ← @echargex/shared — domain model, enums, metadata, geo utils, seed data (ZERO runtime deps)
├── apps/mobile/              ← Expo SDK 58 / React Native 0.88 / React 19.3 app (iOS + Android, one codebase)
├── apps/api/                 ← NestJS REST API (standalone npm project, NOT a workspace; consumes shared via file: dep)
├── docs/                     ← product, architecture, API, operations docs
└── scripts/                  ← build / setup scripts (Android SDK, APK build)
```

## Golden rules for every contributor (human or agent)

1. **The domain contract lives in `packages/shared/src/domain.ts`.** Do not fork types. If you need a
   change, make an additive, backwards-compatible edit and mention it in your report.
   After editing shared, run `npm run build:shared` from the repo root.
2. **Do not run `npm install` in the root workspace or `apps/mobile`.** All mobile dependencies are
   pre-installed. If you truly need a new package, stop and report it instead. (`apps/api` is a
   separate npm project; only the API workstream installs there.)
3. **Do not `git commit`, `git push`, or change branches.** The lead integrates and commits.
4. **Stay inside the files/directories you own** (see your task brief). Shared files are edited only
   additively, and only when your brief says so.
5. **Expo/RN APIs move fast; don't trust memory.** This project uses Expo SDK 58, React Native 0.88,
   expo-router 58, Reanimated 4.7, Gesture Handler 3.3, MapLibre RN 11.5. Before using an API, read the
   package's TypeScript declarations in `node_modules/<pkg>` (e.g. `build/*.d.ts`, `lib/typescript/**`)
   or its README. The internet is mostly blocked (docs.expo.dev may not be reachable).
6. **TypeScript strict, no `any`** (use `unknown` + narrowing). No ts-ignore unless justified in a comment.
7. **Quality gates before reporting done:** `npx tsc --noEmit` (in apps/mobile) passes for your files,
   relevant unit tests pass, no console errors in code paths you added.

## Mobile app conventions (apps/mobile)

- Routing: **expo-router**, routes in `src/app/`. Non-route code goes under `src/` (never in `src/app/`).
- Path alias: `@/*` → `apps/mobile/src/*`. Shared package: `import { ... } from '@echargex/shared'`.
- Server state: **TanStack Query** hooks in `src/api/hooks/*`. Never call the API client directly from
  screens; use hooks.
- Client state: **zustand** stores in `src/stores/*`.
- Forms: **react-hook-form + zod** (`@hookform/resolvers/zod`). Zod v4 is installed.
- UI: only the design system in `src/components/ui` + theme tokens from `useTheme()` (`src/theme`).
  No hard-coded colours, spacing or font sizes in feature code. Support light + dark mode.
- Icons: `@expo/vector-icons` (`MaterialCommunityIcons`) — enum metadata in shared already holds icon names.
- Strings: i18next. Each feature owns a namespace JSON in `src/i18n/locales/en/<namespace>.json`
  (`common`, `onboarding`, `auth`, `driver`, `station`, `vendor`, `account`, `admin`).
  Use `const { t } = useTranslation('driver')`.
- Accessibility: every touchable has `accessibilityRole` + `accessibilityLabel`; min touch target 44×44;
  respect dynamic font sizes (no fixed heights on text containers).
- Performance: FlatList/FlashList-style virtualization for lists, `React.memo` for list rows, avoid
  re-rendering the map on unrelated state changes, images via `expo-image` with caching.
- Errors: user-facing errors via `ErrorState` / toast; never swallow errors silently; log via `src/services/logger.ts`.
- Testing: jest-expo + @testing-library/react-native. Tests live next to code as `*.test.ts(x)`.

## Runtime modes

- `EXPO_PUBLIC_API_MODE=mock` (default) — the app runs a fully functional **on-device demo backend**
  (`src/api/mock`) persisted in AsyncStorage, seeded from `@echargex/shared` seed data, plus synthetic
  stations generated around the device's location. This is what the preview APK ships with.
- `EXPO_PUBLIC_API_MODE=http` + `EXPO_PUBLIC_API_BASE_URL=https://…/v1` — talks to `apps/api`.
- Maps: MapLibre with OpenFreeMap vector tiles (free, keyless). `EXPO_PUBLIC_MAP_STYLE_URL` overrides.
- Demo accounts (mock mode & API seed): `driver@echargex.demo`, `vendor@echargex.demo`,
  `admin@echargex.demo` — password `Demo@1234`.
