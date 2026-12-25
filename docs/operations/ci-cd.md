# CI/CD

Workflows live in `.github/workflows/`. Actions are pinned to major versions
(`actions/checkout@v4`, `actions/setup-node@v4`, `actions/setup-java@v4`,
`android-actions/setup-android@v3`, `gradle/actions/setup-gradle@v4`, `actions/upload-artifact@v4`,
`expo/expo-github-action@v8`, `softprops/action-gh-release@v2`). For a stricter supply-chain
posture, pin them to commit SHAs (Dependabot/Renovate can keep SHAs current).

## `ci.yml` — every PR and push to `main`

| Job | Steps |
|---|---|
| **mobile** | Node 22 → `npm ci` (root workspaces; `postinstall` builds `packages/shared`) → shared typecheck + tests → mobile `tsc --noEmit` → `expo lint` → jest (`--ci`) → `expo config` + `expo export --platform android` (proves the JS bundle builds) |
| **api** | PostGIS 16 service container (`postgis/postgis:16-3.4`) → root `npm ci` + build shared (the API consumes it via `file:`) → `apps/api` `npm ci` → lint → typecheck + build → unit tests → `db:migrate` → e2e tests (`--runInBand`) |

Concurrency cancels superseded runs on the same ref. The API job uses a throw-away JWT secret that
only exists in the ephemeral runner.

Make both jobs **required status checks** on `main` (Settings → Branches → branch protection).

## `android-apk.yml` — installable APK

Triggers: manual (*Run workflow* with variant / API mode / ABIs) and tags `v*`.

1. Node 22, **JDK 17** (Temurin), `android-actions/setup-android`, then
   `scripts/setup-android-sdk.sh` installs the exact platform/build-tools/NDK/CMake versions.
2. `gradle/actions/setup-gradle` caches `~/.gradle` (read-only except on `main` and tags).
3. Optional upload keystore from secrets, then `scripts/build-android-apk.sh`
   (`APP_BUILD_NUMBER` = `github.run_number`).
4. Uploads `dist/*.apk` + `.sha256` as an artifact (30 days); Gradle logs on failure.
5. On a `v*` tag the APK is attached to a GitHub Release. Tag builds set
   `ECX_REQUIRE_RELEASE_SIGNING=true`, so they fail without the upload key.

Secrets / variables:

| Name | Kind | Purpose |
|---|---|---|
| `ECX_UPLOAD_KEYSTORE_BASE64` | secret | `base64 -w0 upload.jks` |
| `ECX_UPLOAD_STORE_PASSWORD`, `ECX_UPLOAD_KEY_ALIAS`, `ECX_UPLOAD_KEY_PASSWORD` | secrets | upload key credentials |
| `EXPO_PUBLIC_API_BASE_URL` | variable | API URL for `http` builds |
| `EXPO_PUBLIC_MAP_STYLE_URL` | variable | optional map style override |
| `ECX_MAVEN_CENTRAL_MIRROR` | variable | optional Artifactory/Nexus proxy of Maven Central |
| `RCT_REACT_NATIVE_MAVEN_MIRROR_ENABLED` | variable | optional `false` to skip RN's direct `repo.reactnative.dev` repository (it is still reached via Maven Central's redirect unless a repository manager is used) |

Use GitHub **Environments** (e.g. `production` with required reviewers) if signing secrets should
only be released after approval.

## `eas-build.yml` — EAS cloud builds (Android + iOS)

Manual workflow: choose platform (`android`/`ios`/`all`), profile (`preview`, `preview-http`,
`production`, `development`) and optional auto-submit for production. Starts the build with
`--no-wait`; follow progress on expo.dev.

Setup: `eas init` (set `EAS_PROJECT_ID` / commit `extra.eas.projectId`), create an Expo access token
and store it as the `EXPO_TOKEN` secret, configure credentials once with `eas credentials`, and define
`EXPO_PUBLIC_API_BASE_URL` as an EAS environment variable for `preview`/`production`.

## `deploy-api.yml` — API image + Render redeploy

Manual workflow (*Run workflow*): builds `apps/api/Dockerfile` (context = repo root, BuildKit GHA
cache), pushes `ghcr.io/<owner>/echargex-api:{sha-<short>, <branch>, latest on the default branch}`
using the built-in `GITHUB_TOKEN` (`packages: write`), then optionally POSTs the Render deploy hook.

| Name | Kind | Purpose |
|---|---|---|
| `RENDER_DEPLOY_HOOK_URL` | secret | Render → service → Settings → Deploy Hook (skipped with a warning when unset) |
| `ECX_API_PUBLIC_URL` | variable | e.g. `https://echargex-api.onrender.com` — enables the `/health/ready` smoke test |

Hosting targets and first-time setup: [deploy.md](./deploy.md).

## Release process (suggested)

1. Merge to `main` with green CI.
2. Bump `VERSION` in `apps/mobile/app.config.ts` for user-visible releases.
3. Tag `vX.Y.Z` → signed APK attached to the GitHub Release (QA / sideloading).
4. EAS Build `production` (or `scripts/build-android-aab.sh` with the upload key) → Play internal
   track / TestFlight → staged rollout.

## Running CI checks locally

```bash
npm ci && npm run build:shared
npm run typecheck && npm run lint && npm test
(cd apps/mobile && npx expo export --platform android --output-dir /tmp/export-check)
(cd apps/api && npm ci && npm run lint && npm run build && npm test)
scripts/build-android-apk.sh            # full native build (needs Android SDK, JDK 17)
```
