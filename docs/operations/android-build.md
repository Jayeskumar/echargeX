# Android build (APK / AAB)

eChargeX is an Expo SDK 58 / React Native 0.88 app using **Continuous Native Generation (CNG)**:
`apps/mobile/android/` is *generated* by `expo prebuild` and is **git-ignored**. Never hand-edit it —
every native customisation lives in `apps/mobile/app.config.ts` or a config plugin in
`apps/mobile/plugins/`, so a fresh `prebuild --clean` always reproduces the same project.

## 1. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 22 LTS (≥ 20) | `npm ci` at the repo root (workspaces: `apps/mobile`, `packages/shared`) |
| JDK | **17** (recommended) or 21 | Gradle can run on 21, but the React Native Gradle plugin compiles with `jvmToolchain(17)`, so a JDK 17 must be installed (`apt-get install openjdk-17-jdk-headless`, `brew install --cask zulu@17`, SDKMAN…) |
| Android SDK | see below | `scripts/setup-android-sdk.sh` installs exactly what is needed |
| Disk / RAM | ~15 GB free, ≥ 8 GB RAM | first build downloads ~1.5 GB of Gradle/Maven artifacts |

### Android SDK packages

Versions are derived from the installed `react-native` (its `gradle/libs.versions.toml` is the
version catalog Expo's root-project plugin reads), not hard-coded:

| Package | Version (RN 0.88.2) |
|---|---|
| `platforms;android-37.0` | compileSdk 37 (targetSdk 36, minSdk 24) |
| `build-tools;37.0.0` | |
| `ndk;27.1.12297006` | NDK r27b |
| `cmake;3.22.1`, `cmake;3.30.5` | AGP default + RN's pinned CMake |
| `platform-tools` | adb |
| Toolchain | AGP 9.2.1 · Gradle 9.4.1 (wrapper) · Kotlin 2.2.x |

```bash
sudo mkdir -p /opt/android-sdk && sudo chown "$USER" /opt/android-sdk   # once
scripts/setup-android-sdk.sh                       # idempotent; ANDROID_HOME defaults to /opt/android-sdk
export ANDROID_HOME=/opt/android-sdk ANDROID_SDK_ROOT=/opt/android-sdk
```

Override the location with `ANDROID_HOME=…`, add packages with `EXTRA_SDK_PACKAGES="platforms;android-36"`.

## 2. One-command builds

```bash
# Installable preview APK (on-device demo backend, debug-key "preview" signing)
scripts/build-android-apk.sh
# → dist/eChargeX-1.0.0-1-preview.apk (+ .sha256)

# Against a real API, single ABI, specific build number
APP_BUILD_NUMBER=42 EXPO_PUBLIC_API_MODE=http EXPO_PUBLIC_API_BASE_URL=https://api.example.com/v1 \
  scripts/build-android-apk.sh --abis arm64-v8a

# Play Store bundle (requires the upload keystore, see §3)
scripts/build-android-aab.sh
# → dist/eChargeX-1.0.0-<n>-production.aab
```

What the scripts do: preflight (Node, JDK, `ANDROID_HOME`) → validate env → build
`packages/shared` → `expo prebuild --platform android --clean --no-install` →
`./gradlew assembleRelease|bundleRelease -PreactNativeArchitectures=<abis>` (retried automatically on
transient HTTP 429/5xx from Maven repositories) → copy to `dist/` → print version, ABIs, signing
certificate (`apksigner`), size and SHA-256. Gradle logs go to `dist/logs/`. `--help` lists every option.

Iterating locally after the first build: `--skip-prebuild --skip-shared` reuses `android/`
(native config changes are then *not* applied).

### Debug build / running on a device

```bash
cd apps/mobile
npx expo prebuild --platform android --clean --no-install
cd android && ./gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a
# or, with a device/emulator attached: npx expo run:android
```

Debug builds load JS from Metro (`npx expo start`); release builds embed the Hermes bytecode bundle.

## 3. Signing

| Situation | What happens |
|---|---|
| No `ECX_UPLOAD_*` set | Release build is signed with the **debug keystore** and Gradle prints a `PREVIEW SIGNING` banner. OK for internal QA APKs, **never** for Google Play. |
| All four `ECX_UPLOAD_*` set | Signed (v1+v2+v3) with your upload key. |
| Some set, some missing | Build **fails** (no silent downgrade). |
| `ECX_REQUIRE_RELEASE_SIGNING=true` (default for `build-android-aab.sh` and tag builds in CI) | Build fails without an upload key. |

Variables (environment or Gradle properties, e.g. in `~/.gradle/gradle.properties`):
`ECX_UPLOAD_STORE_FILE` (absolute, or relative to `apps/mobile`), `ECX_UPLOAD_STORE_PASSWORD`,
`ECX_UPLOAD_KEY_ALIAS`, `ECX_UPLOAD_KEY_PASSWORD`. Implemented by
`apps/mobile/plugins/withAndroidReleaseSigning.js`; credentials are read at Gradle execution time and
never written into generated files. `*.jks`/`*.keystore` are git-ignored — keep keystores in a
secrets manager.

### Production: Play App Signing (recommended)

1. Generate an **upload key** (once, store it in your vault):
   ```bash
   keytool -genkeypair -v -storetype PKCS12 -keystore echargex-upload.jks -alias upload \
     -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=eChargeX, O=<Company>, C=<CC>"
   ```
2. In Play Console create the app (`com.echargex.app`) and enrol in **Play App Signing** — Google
   holds the app-signing key; you sign uploads with the upload key. A lost upload key can be reset by
   Google support; the app-signing key cannot be lost.
3. Build: `ECX_UPLOAD_STORE_FILE=… ECX_UPLOAD_STORE_PASSWORD=… ECX_UPLOAD_KEY_ALIAS=upload ECX_UPLOAD_KEY_PASSWORD=… APP_BUILD_NUMBER=<monotonic> scripts/build-android-aab.sh`
4. Upload the `.aab` to the internal testing track first; promote after QA.
5. For CI, store the keystore base64-encoded as the secret `ECX_UPLOAD_KEYSTORE_BASE64`
   (`base64 -w0 echargex-upload.jks`) plus the three password/alias secrets (see `ci-cd.md`).

`versionCode` = `APP_BUILD_NUMBER` and must increase for every Play upload (CI uses the run number;
EAS uses remote auto-increment). `versionName` comes from `VERSION` in `app.config.ts`.

## 4. ABIs

Default: `arm64-v8a,armeabi-v7a` (all real phones of the last decade). Add `x86_64` for emulators /
Chromebooks: `--abis arm64-v8a,armeabi-v7a,x86_64` or `ECX_ANDROID_ABIS=…`. Each ABI adds ~15–20 MB
to a universal APK and native compile time. AABs let Play deliver per-ABI splits automatically.

## 5. Build tuning (plugins/withAndroidGradleProperties.js)

`org.gradle.jvmargs=-Xmx6g -XX:MaxMetaspaceSize=1g` (override `ECX_GRADLE_JVMARGS`), parallel +
build cache on, Kotlin daemon `-Xmx3g` (`ECX_KOTLIN_JVMARGS`), Hermes on, New Architecture on (Expo
default), network retry with back-off for Maven repositories. R8 minification + resource shrinking:
`ECX_ANDROID_MINIFY=1` (off by default until the release has been regression-tested with R8).
Release builds disallow cleartext HTTP (`ECX_ANDROID_ALLOW_CLEARTEXT=1` for LAN QA only); the
`SYSTEM_ALERT_WINDOW` permission is stripped from release (kept in debug for the dev menu).

### JitPack policy (plugins/withAndroidRepositoryHardening.js)

JitPack (builds artifacts on demand from GitHub sources) is **disabled by default**: the Expo
template's `jitpack.io` repository is removed and React Native's `includeJitpackRepository=false` is
set. The only JitPack-only native dependency is **expo-blur** (`com.github.Dimezis:BlurView`), which
the app does not use, so it is excluded from Android autolinking. If app code ever imports
`expo-blur`, `expo prebuild` fails with an explicit message; then either drop the import or build with
`ECX_ANDROID_ALLOW_JITPACK=1` (requires access to `jitpack.io`, or a repository-manager proxy of it).

### Required network egress

| Host | Why |
|---|---|
| `dl.google.com`, `maven.google.com` | Android SDK packages, Google Maven (AGP, AndroidX) |
| `repo.maven.apache.org` (`repo1.maven.org`) | Maven Central |
| **`repo.reactnative.dev`** | React Native's artifact CDN. **Mandatory**: Maven Central answers the `react-android` / `hermes-android` AARs with `301 → https://repo.reactnative.dev/maven2/…`, so disabling RN's mirror does not avoid this host. |
| `plugins.gradle.org`, `plugins-artifacts.gradle.org` | Gradle Plugin Portal (e.g. foojay toolchain resolver) |
| `services.gradle.org` | Gradle wrapper distribution |
| `registry.npmjs.org` | `npm ci` |

React Native's Gradle plugin also lists `repo.reactnative.dev` *in front of* Maven Central for
`com.facebook.react` / `com.facebook.hermes`. That is controlled at build time by
`RCT_REACT_NATIVE_MAVEN_MIRROR_ENABLED` (default `true`; the build scripts set `false` when
`ECX_MAVEN_CENTRAL_MIRROR` routes Central through a repository manager, which follows the redirect
server-side), or pinned at prebuild with `ECX_ANDROID_RN_MAVEN_MIRROR=0|1`
(→ `react.internal.reactNativeMavenMirrorEnabled`). In a locked-down network, proxy both Maven
Central and `repo.reactnative.dev` through Artifactory/Nexus and set `ECX_MAVEN_CENTRAL_MIRROR`.

## 6. Troubleshooting

| Symptom | Fix |
|---|---|
| `SDK location not found` | `export ANDROID_HOME=/opt/android-sdk` (or run `scripts/setup-android-sdk.sh`) |
| `No matching toolchains found for requested specification: {languageVersion=17}` / foojay download errors | Install a JDK 17 (see prerequisites). Gradle auto-detects `/usr/lib/jvm/*`, SDKMAN, `JAVA_HOME_17_X64`. |
| `Received status code 429 from server: Too Many Requests` (Maven Central) | Rate-limited egress. The scripts retry with back-off (`ECX_GRADLE_ATTEMPTS`, default 3); add `ECX_GRADLE_ARGS="--max-workers=2"`. In an enterprise network point `ECX_MAVEN_CENTRAL_MIRROR` at your Artifactory/Nexus proxy of Maven Central (`scripts/gradle/maven-mirror.init.gradle`). |
| `Could not GET …jitpack.io…` / `403 … jitpack.io` | A dependency needs JitPack: add it to `JITPACK_ONLY_MODULES` in the hardening plugin, or prebuild with `ECX_ANDROID_ALLOW_JITPACK=1` where jitpack.io is reachable. |
| Prebuild error `… import(s) expo-blur … only published on JitPack` | See *JitPack policy* above. |
| `403 … repo.reactnative.dev` (also behind a `repo.maven.apache.org` URL) | The host is mandatory (see *Required network egress*): allow it, or use a repository manager that proxies Maven Central and follows its redirects (`ECX_MAVEN_CENTRAL_MIRROR`). |
| `HTTP 401/403` from a repository | Permanent (network allow-list / credentials); the scripts don't retry it. |
| `Incomplete release signing configuration` | Set all four `ECX_UPLOAD_*` or none. |
| `ECX_UPLOAD_STORE_FILE does not exist` | Use an absolute path, or one relative to `apps/mobile`. |
| App shows old API mode / URL | `EXPO_PUBLIC_*` are inlined at bundle time; rebuild. The bundle task tracks them as inputs, so a plain re-run is enough. A `apps/mobile/.env.local` can also set them — explicit environment variables win. |
| Out of memory / daemon killed | Lower `ECX_GRADLE_JVMARGS="-Xmx4g -XX:MaxMetaspaceSize=1g"`, use `ECX_GRADLE_ARGS="--max-workers=2"`, or build a single ABI. |
| `CMake '3.x' was not found` | `EXTRA_SDK_PACKAGES="cmake;3.x" scripts/setup-android-sdk.sh` |
| Manifest merger / native config looks wrong | Never patch `android/` — fix the config plugin / `app.config.ts`, then `expo prebuild --clean`. Inspect with `npx expo config --type prebuild`. |
| Clean slate | `rm -rf apps/mobile/android ~/.gradle/caches/build-cache-*` and rebuild |
