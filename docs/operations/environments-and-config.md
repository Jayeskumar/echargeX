# Environments & configuration

All configuration is **build-time**: Expo inlines `EXPO_PUBLIC_*` variables into the JS bundle and
`app.config.ts` is evaluated during `expo prebuild` / bundling. Changing a value requires a rebuild.
Never put secrets in `EXPO_PUBLIC_*` variables — they ship inside the app.

## App variants (`APP_VARIANT`)

| Variant | App name | Android package / iOS bundle id | Typical use |
|---|---|---|---|
| `development` | eChargeX (Dev) | `com.echargex.app.dev` | debug builds against Metro; installs side by side with the others |
| `preview` (default) | eChargeX | `com.echargex.app` | internal QA / demo APK, usually `mock` API |
| `production` | eChargeX | `com.echargex.app` | store builds, `http` API |

## Runtime (JS) variables — `EXPO_PUBLIC_*`

| Variable | Default | Meaning |
|---|---|---|
| `EXPO_PUBLIC_API_MODE` | `mock` | `mock` = fully functional on-device demo backend (`src/api/mock`, AsyncStorage, seeded from `@echargex/shared`, synthetic stations around the device). `http` = real eChargeX API (`apps/api`). |
| `EXPO_PUBLIC_API_BASE_URL` | `http://10.0.2.2:3000/v1` (emulator → host) | API base URL for `http` mode. Release builds block cleartext, so use `https://`. The build scripts refuse `http` mode without an explicit URL. |
| `EXPO_PUBLIC_MAP_STYLE_URL` | `https://tiles.openfreemap.org/styles/liberty` | MapLibre style JSON (OpenFreeMap: free, keyless, OSM data). Swap for MapTiler/Stadia/self-hosted tiles without code changes. |
| `EXPO_PUBLIC_MAP_STYLE_URL_DARK` | falls back to `EXPO_PUBLIC_MAP_STYLE_URL` | Dark-mode map style |
| `EXPO_PUBLIC_MOCK_LATENCY_MS` | `350` | Simulated latency of the mock backend |
| `EXPO_PUBLIC_GOOGLE_PLACES_API_KEY` | empty | Optional (future) address autocomplete; restrict the key to the app's package + SHA-1 in Google Cloud |

Local development: copy `apps/mobile/.env.example` to `apps/mobile/.env.local` (git-ignored).
Variables exported in the shell/CI override `.env*` files.

### Mock vs http mode

- **mock** — no server needed; data persists on the device; demo accounts
  `driver@echargex.demo`, `vendor@echargex.demo`, `admin@echargex.demo` / `Demo@1234`. This is what the
  preview APK ships with.
- **http** — run the API (`apps/api`, NestJS + PostGIS) and point `EXPO_PUBLIC_API_BASE_URL` at it,
  e.g. `http://10.0.2.2:3000/v1` for a debug build on the Android emulator, `https://api.<domain>/v1`
  for release builds.

## Build-time variables (native / CI)

| Variable | Default | Read by | Meaning |
|---|---|---|---|
| `APP_VARIANT` | `preview` (`production` for AAB) | app.config.ts | see above |
| `APP_BUILD_NUMBER` | `1` | app.config.ts | Android `versionCode` / iOS `buildNumber`; must increase per store upload |
| `ECX_ANDROID_ABIS` | `arm64-v8a,armeabi-v7a` | plugins/withAndroidGradleProperties, build scripts | ABIs to compile |
| `ECX_ANDROID_MINIFY` | off | app.config.ts → expo-build-properties | R8 + resource shrinking in release |
| `ECX_ANDROID_ALLOW_CLEARTEXT` | off | app.config.ts | allow `http://` in release builds (LAN QA only) |
| `ECX_ANDROID_ALLOW_JITPACK` | off | plugins/withAndroidRepositoryHardening | keep JitPack (template repo + RN `includeJitpackRepository`) and autolink JitPack-only modules (expo-blur) |
| `RCT_REACT_NATIVE_MAVEN_MIRROR_ENABLED` | `true` (`false` if `ECX_MAVEN_CENTRAL_MIRROR` is set) | React Native Gradle plugin (build time) | put `repo.reactnative.dev` in front of Maven Central for RN artifacts (the host is needed either way, Central redirects there) |
| `ECX_ANDROID_RN_MAVEN_MIRROR` | unset | plugins/withAndroidRepositoryHardening (prebuild) | `0`/`1` pins the above as the Gradle property `react.internal.reactNativeMavenMirrorEnabled` |
| `ECX_GRADLE_JVMARGS` / `ECX_KOTLIN_JVMARGS` | `-Xmx6g -XX:MaxMetaspaceSize=1g …` / `-Xmx3g` | plugins/withAndroidGradleProperties | Gradle / Kotlin daemon memory |
| `ECX_UPLOAD_STORE_FILE`, `ECX_UPLOAD_STORE_PASSWORD`, `ECX_UPLOAD_KEY_ALIAS`, `ECX_UPLOAD_KEY_PASSWORD` | unset → preview signing | plugins/withAndroidReleaseSigning (Gradle, at build time) | upload keystore |
| `ECX_REQUIRE_RELEASE_SIGNING` | `false` (`true` for AAB / tag builds) | same | fail instead of debug-key signing |
| `ECX_ALLOW_PREVIEW_SIGNING` | unset | build-android-aab.sh | allow a debug-signed test AAB |
| `ECX_MAVEN_CENTRAL_MIRROR` (+ `ECX_MAVEN_MIRROR_USERNAME/PASSWORD`) | unset | scripts/gradle/maven-mirror.init.gradle | route Maven Central via your repository manager |
| `ECX_GRADLE_ARGS`, `ECX_GRADLE_ATTEMPTS` | –, `3` | build scripts | extra Gradle args; retries on transient download errors |
| `EAS_PROJECT_ID`, `EXPO_OWNER` | unset | app.config.ts | link to the EAS project for cloud builds |
| `ANDROID_HOME` | `/opt/android-sdk` if present | build scripts, Gradle | Android SDK location |

Inspect the fully resolved config: `cd apps/mobile && npx expo config --type public` (or `--type prebuild`
to see what the native project will receive).

## EAS profiles (`apps/mobile/eas.json`)

| Profile | Output | Env |
|---|---|---|
| `development` | Android debug APK / iOS simulator build | `APP_VARIANT=development`, mock |
| `preview` | Android APK, iOS ad hoc; internal distribution | `APP_VARIANT=preview`, `EXPO_PUBLIC_API_MODE=mock` |
| `preview-http` | as preview | `EXPO_PUBLIC_API_MODE=http` + EAS env var `EXPO_PUBLIC_API_BASE_URL` |
| `live` | as preview (installable APK) | `EXPO_PUBLIC_API_MODE=http` + `EXPO_PUBLIC_API_BASE_URL` **inline in eas.json** (placeholder `https://echargex-api.onrender.com/v1` — replace with the URL printed by `scripts/deploy/render-deploy.sh`) |
| `production` | Android AAB / iOS App Store; remote auto-incremented build numbers | `APP_VARIANT=production`, `EXPO_PUBLIC_API_MODE=http` + EAS env var `EXPO_PUBLIC_API_BASE_URL` |

Except for the `live` demo profile, `EXPO_PUBLIC_API_BASE_URL` for EAS is deliberately not in `eas.json`; define it per EAS environment
(`npx eas-cli env:create --environment production --name EXPO_PUBLIC_API_BASE_URL --value https://… --visibility plaintext`).

## API (`apps/api`)

Validated at startup by `apps/api/src/config/env.ts` (zod). Required: `DATABASE_URL`
(`postgres://…`, PostGIS), `JWT_ACCESS_SECRET` (≥ 32 chars). Everything else has defaults (port 3000,
rate limits, CORS, Swagger, logging). See the API README / `.env.example` in `apps/api`.

Container-only variables (read by `scripts/deploy/api-start.sh`, the image's start command):
`DB_BOOTSTRAP_ON_START=true` runs migrate + seed-if-empty before the server (single-instance hosts);
`PUBLIC_BASE_URL` falls back to `RENDER_EXTERNAL_URL` / `https://$FLY_APP_NAME.fly.dev` /
`https://$RAILWAY_PUBLIC_DOMAIN`. Hosted deployments: [deploy.md](./deploy.md).

### Live APK against a deployed API

```bash
EXPO_PUBLIC_API_MODE=http EXPO_PUBLIC_API_BASE_URL=https://<host>/v1 scripts/build-android-apk.sh
```
