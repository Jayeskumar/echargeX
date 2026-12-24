#!/usr/bin/env bash
# =============================================================================
# eChargeX — shared implementation for scripts/build-android-apk.sh and build-android-aab.sh.
# Not meant to be executed directly: source it and call `ecx_android_build <apk|aab>`.
# =============================================================================

ECX_REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ECX_MOBILE_DIR="$ECX_REPO_ROOT/apps/mobile"
ECX_ANDROID_DIR="$ECX_MOBILE_DIR/android"
ECX_DIST_DIR="${ECX_DIST_DIR:-$ECX_REPO_ROOT/dist}"
ECX_LOG_DIR="${ECX_LOG_DIR:-$ECX_DIST_DIR/logs}"

ecx_log()  { printf '\033[1;34m[eChargeX build]\033[0m %s\n' "$*"; }
ecx_ok()   { printf '\033[1;32m[eChargeX build]\033[0m %s\n' "$*"; }
ecx_warn() { printf '\033[1;33m[eChargeX build] WARN:\033[0m %s\n' "$*" >&2; }
ecx_die()  { printf '\033[1;31m[eChargeX build] ERROR:\033[0m %s\n' "$*" >&2; exit 1; }
ecx_step() { printf '\n\033[1;36m━━ %s ━━\033[0m\n' "$*"; }

ecx_usage() {
  local kind="$1" dv=preview
  [[ "$kind" == aab ]] && dv=production
  cat <<EOF
Usage: scripts/build-android-${kind}.sh [options]

Builds a signed Android ${kind^^} of eChargeX (React Native / Expo, Continuous Native Generation).

Options:
  --abis <list>        Comma-separated ABIs (default: \$ECX_ANDROID_ABIS or arm64-v8a,armeabi-v7a)
  --skip-prebuild      Reuse the existing apps/mobile/android folder (faster local iteration)
  --skip-shared        Don't rebuild packages/shared
  -h, --help           Show this help

Environment (all optional):
  APP_VARIANT               development | preview | production      (default: $dv)
  APP_BUILD_NUMBER          Android versionCode / iOS buildNumber    (default: 1)
  EXPO_PUBLIC_API_MODE      mock | http                              (default: mock)
  EXPO_PUBLIC_API_BASE_URL  required when API mode is http (https://…/v1)
  EXPO_PUBLIC_MAP_STYLE_URL MapLibre style URL override (default: OpenFreeMap "liberty")
  ECX_ANDROID_ABIS          ABIs (see --abis)
  ECX_ANDROID_MINIFY=1      enable R8 + resource shrinking
  ECX_UPLOAD_STORE_FILE / ECX_UPLOAD_STORE_PASSWORD / ECX_UPLOAD_KEY_ALIAS / ECX_UPLOAD_KEY_PASSWORD
                            upload keystore (absent → debug-keystore "preview" signing; APK only)
  ECX_REQUIRE_RELEASE_SIGNING=true   fail instead of falling back to preview signing
  ECX_MAVEN_CENTRAL_MIRROR  route Maven Central through your repository manager
  RCT_REACT_NATIVE_MAVEN_MIRROR_ENABLED  true|false — React Native's repo.reactnative.dev CDN
                            (default: true; false when ECX_MAVEN_CENTRAL_MIRROR is set)
  ECX_GRADLE_ARGS           extra Gradle arguments (e.g. "--max-workers=2 --offline")
  ECX_GRADLE_ATTEMPTS       re-run Gradle this many times on transient network errors (default: 3)
EOF
}

# --- preflight ---------------------------------------------------------------
ecx_resolve_android_home() {
  if [[ -z "${ANDROID_HOME:-}" ]]; then
    if [[ -n "${ANDROID_SDK_ROOT:-}" ]]; then ANDROID_HOME="$ANDROID_SDK_ROOT"
    elif [[ -d /opt/android-sdk ]]; then ANDROID_HOME=/opt/android-sdk
    elif [[ -d "$HOME/Android/Sdk" ]]; then ANDROID_HOME="$HOME/Android/Sdk"
    elif [[ -d "$HOME/Library/Android/sdk" ]]; then ANDROID_HOME="$HOME/Library/Android/sdk"
    fi
  fi
  [[ -n "${ANDROID_HOME:-}" && -d "$ANDROID_HOME" ]] ||
    ecx_die "ANDROID_HOME is not set / does not exist. Run scripts/setup-android-sdk.sh first, then export ANDROID_HOME."
  [[ -d "$ANDROID_HOME/platforms" && -d "$ANDROID_HOME/build-tools" ]] ||
    ecx_die "ANDROID_HOME=$ANDROID_HOME has no platforms/ or build-tools/. Run scripts/setup-android-sdk.sh."
  export ANDROID_HOME ANDROID_SDK_ROOT="$ANDROID_HOME"
}

ecx_java_major() { "$1" -XshowSettings:properties -version 2>&1 | sed -n -E 's/^ *java\.specification\.version = ([0-9]+).*/\1/p' | head -n1; }

ecx_preflight() {
  ecx_step "Preflight"
  command -v node >/dev/null || ecx_die "node not found (Node 20+ required)"
  local node_major; node_major="$(node -p 'process.versions.node.split(".")[0]')"
  (( node_major >= 20 )) || ecx_die "Node $node_major found; Node 20+ required"
  [[ -d "$ECX_REPO_ROOT/node_modules/expo" ]] || ecx_die "node_modules missing — run 'npm ci' at the repo root first"

  local java_bin="${JAVA_HOME:+$JAVA_HOME/bin/}java"
  command -v "$java_bin" >/dev/null || ecx_die "java not found (JDK 17 or 21 required)"
  local jmajor; jmajor="$(ecx_java_major "$java_bin")"
  [[ -n "$jmajor" ]] && (( jmajor >= 17 )) || ecx_die "JDK 17+ required for Gradle (found: ${jmajor:-unknown})"
  # The React Native Gradle plugin compiles with `jvmToolchain(17)`: a JDK 17 must be discoverable
  # (current JVM, /usr/lib/jvm, SDKMAN, JAVA_HOME_17_* …) or Gradle tries to download one.
  if (( jmajor != 17 )) && ! compgen -G "/usr/lib/jvm/*17*" >/dev/null && ! compgen -G "/Library/Java/JavaVirtualMachines/*17*" >/dev/null &&
     [[ -z "${JAVA_HOME_17_X64:-}${JAVA_HOME_17_ARM64:-}" ]]; then
    ecx_warn "No JDK 17 found (Gradle runs on JDK $jmajor). The React Native Gradle plugin needs a JDK 17 toolchain;"
    ecx_warn "install one (e.g. 'apt-get install openjdk-17-jdk-headless') if the build fails with a toolchain error."
  fi
  ecx_resolve_android_home
  ecx_log "node $(node -v) · java $jmajor · ANDROID_HOME=$ANDROID_HOME"
}

ecx_validate_env() {
  case "$APP_VARIANT" in development|preview|production) ;; *) ecx_die "APP_VARIANT must be development|preview|production (got '$APP_VARIANT')";; esac
  case "$EXPO_PUBLIC_API_MODE" in
    mock) ;;
    http)
      [[ -n "${EXPO_PUBLIC_API_BASE_URL:-}" ]] || ecx_die "EXPO_PUBLIC_API_MODE=http requires EXPO_PUBLIC_API_BASE_URL"
      if [[ "$EXPO_PUBLIC_API_BASE_URL" == http://* && ! "${ECX_ANDROID_ALLOW_CLEARTEXT:-}" =~ ^(1|true|yes)$ ]]; then
        ecx_die "EXPO_PUBLIC_API_BASE_URL is http:// but release builds block cleartext traffic. Use https:// or set ECX_ANDROID_ALLOW_CLEARTEXT=1 (QA only)."
      fi ;;
    *) ecx_die "EXPO_PUBLIC_API_MODE must be mock|http (got '$EXPO_PUBLIC_API_MODE')";;
  esac
  [[ "$APP_BUILD_NUMBER" =~ ^[1-9][0-9]*$ ]] || ecx_die "APP_BUILD_NUMBER must be a positive integer (got '$APP_BUILD_NUMBER')"
  (( APP_BUILD_NUMBER <= 2100000000 )) || ecx_die "APP_BUILD_NUMBER exceeds Google Play's versionCode limit"
  [[ "$ECX_ANDROID_ABIS" =~ ^(arm64-v8a|armeabi-v7a|x86_64|x86)(,(arm64-v8a|armeabi-v7a|x86_64|x86))*$ ]] ||
    ecx_die "Invalid ABI list '$ECX_ANDROID_ABIS' (allowed: arm64-v8a, armeabi-v7a, x86_64, x86)"
}

# --- gradle with retry on transient network failures --------------------------
ecx_gradle() {
  local log="$1"; shift
  local attempts="${ECX_GRADLE_ATTEMPTS:-3}" i rc=1
  local -a init_args=()
  [[ -n "${ECX_MAVEN_CENTRAL_MIRROR:-}" ]] && init_args=(--init-script "$ECX_REPO_ROOT/scripts/gradle/maven-mirror.init.gradle")
  # shellcheck disable=SC2206
  local -a extra=(${ECX_GRADLE_ARGS:-})
  [[ "${CI:-}" =~ ^(1|true)$ ]] && extra+=(--no-daemon)
  for (( i = 1; i <= attempts; i++ )); do
    ecx_log "gradle (attempt $i/$attempts): $* ${extra[*]}"
    rc=0
    # `|| rc=$?` keeps errexit/ERR traps from aborting so transient failures can be retried.
    (cd "$ECX_ANDROID_DIR" && ./gradlew "${init_args[@]}" "$@" --continue --console=plain "${extra[@]}") 2>&1 | tee "$log" || rc=$?
    (( rc == 0 )) && return 0
    if grep -q -E "status code 40[13]" "$log"; then
      ecx_warn "a repository refused access (HTTP 401/403) — not retrying; check network allow-lists / credentials"
      break
    fi
    if (( i < attempts )) && grep -q -E "status code (429|5[0-9][0-9])|Could not (GET|HEAD|resolve)|was not found in any of the following sources|Read timed out|Connection reset|Remote host terminated" "$log"; then
      ecx_warn "transient dependency-download failure — retrying in $(( 20 * i ))s (downloaded artifacts are cached)"
      sleep $(( 20 * i ))
      continue
    fi
    break
  done
  ecx_die "Gradle failed (exit $rc). Full log: $log"
}

# --- main ----------------------------------------------------------------------
ecx_android_build() {
  local kind="$1"; shift   # apk | aab
  local skip_prebuild=0 skip_shared=0
  while (( $# )); do
    case "$1" in
      --abis) ECX_ANDROID_ABIS="${2:?--abis needs a value}"; shift 2 ;;
      --abis=*) ECX_ANDROID_ABIS="${1#*=}"; shift ;;
      --skip-prebuild) skip_prebuild=1; shift ;;
      --skip-shared) skip_shared=1; shift ;;
      -h|--help) ecx_usage "$kind"; exit 0 ;;
      *) ecx_usage "$kind" >&2; ecx_die "unknown option: $1" ;;
    esac
  done

  local default_variant=preview
  [[ "$kind" == aab ]] && default_variant=production
  export APP_VARIANT="${APP_VARIANT:-$default_variant}"
  export APP_BUILD_NUMBER="${APP_BUILD_NUMBER:-1}"
  export EXPO_PUBLIC_API_MODE="${EXPO_PUBLIC_API_MODE:-mock}"
  export ECX_ANDROID_ABIS="${ECX_ANDROID_ABIS:-arm64-v8a,armeabi-v7a}"
  [[ -n "${EXPO_PUBLIC_API_BASE_URL:-}" ]] && export EXPO_PUBLIC_API_BASE_URL
  [[ -n "${EXPO_PUBLIC_MAP_STYLE_URL:-}" ]] && export EXPO_PUBLIC_MAP_STYLE_URL
  export NODE_ENV=production EXPO_NO_TELEMETRY=1
  # React Native's artifact CDN (repo.reactnative.dev). Maven Central 301-redirects the react-android /
  # hermes-android AARs there anyway, so it must be reachable either directly (default) or through
  # your repository manager: with ECX_MAVEN_CENTRAL_MIRROR set we skip the direct CDN by default.
  if [[ -z "${RCT_REACT_NATIVE_MAVEN_MIRROR_ENABLED:-}" && -n "${ECX_MAVEN_CENTRAL_MIRROR:-}" ]]; then
    export RCT_REACT_NATIVE_MAVEN_MIRROR_ENABLED=false
  fi
  # Play Store bundles must never be debug-signed unless explicitly allowed.
  if [[ "$kind" == aab && ! "${ECX_ALLOW_PREVIEW_SIGNING:-}" =~ ^(1|true|yes)$ ]]; then
    export ECX_REQUIRE_RELEASE_SIGNING="${ECX_REQUIRE_RELEASE_SIGNING:-true}"
  fi

  local started; started=$(date +%s)
  mkdir -p "$ECX_DIST_DIR" "$ECX_LOG_DIR"
  ecx_preflight
  ecx_validate_env
  ecx_log "variant=$APP_VARIANT build=$APP_BUILD_NUMBER apiMode=$EXPO_PUBLIC_API_MODE abis=$ECX_ANDROID_ABIS"
  [[ -n "${EXPO_PUBLIC_API_BASE_URL:-}" ]] && ecx_log "apiBaseUrl=$EXPO_PUBLIC_API_BASE_URL"
  [[ -n "${EXPO_PUBLIC_MAP_STYLE_URL:-}" ]] && ecx_log "mapStyleUrl=$EXPO_PUBLIC_MAP_STYLE_URL"

  if (( ! skip_shared )); then
    ecx_step "Build @echargex/shared"
    (cd "$ECX_REPO_ROOT" && npm run --silent build:shared) || ecx_die "packages/shared build failed"
  fi

  if (( skip_prebuild )); then
    [[ -x "$ECX_ANDROID_DIR/gradlew" ]] || ecx_die "--skip-prebuild given but $ECX_ANDROID_DIR does not exist"
    ecx_warn "skipping expo prebuild — native config changes in app.config.ts / plugins are NOT applied"
  else
    ecx_step "expo prebuild (Continuous Native Generation)"
    (cd "$ECX_MOBILE_DIR" && CI=1 EXPO_OFFLINE="${EXPO_OFFLINE:-1}" npx expo prebuild --platform android --clean --no-install) ||
      ecx_die "expo prebuild failed"
  fi

  local task out_glob ext
  if [[ "$kind" == apk ]]; then
    task=assembleRelease; out_glob="$ECX_ANDROID_DIR/app/build/outputs/apk/release/*.apk"; ext=apk
  else
    task=bundleRelease; out_glob="$ECX_ANDROID_DIR/app/build/outputs/bundle/release/*.aab"; ext=aab
  fi

  ecx_step "Gradle $task"
  rm -f $out_glob
  local gradle_log; gradle_log="$ECX_LOG_DIR/gradle-$task-$(date +%Y%m%d-%H%M%S).log"
  ecx_gradle "$gradle_log" "$task" "-PreactNativeArchitectures=$ECX_ANDROID_ABIS"

  # shellcheck disable=SC2206
  local outputs=($out_glob)
  [[ ${#outputs[@]} -eq 1 && -f "${outputs[0]}" ]] || ecx_die "expected exactly one .$ext in $(dirname "$out_glob"), found: ${outputs[*]}"

  # Version comes from what was actually generated (app.config.ts → android/app/build.gradle).
  local version_name version_code
  version_name="$(sed -n -E 's/^[[:space:]]*versionName[[:space:]]+"([^"]+)".*/\1/p' "$ECX_ANDROID_DIR/app/build.gradle" | head -n1)"
  version_code="$(sed -n -E 's/^[[:space:]]*versionCode[[:space:]]+([0-9]+).*/\1/p' "$ECX_ANDROID_DIR/app/build.gradle" | head -n1)"
  [[ -n "$version_name" && -n "$version_code" ]] || ecx_die "could not read versionName/versionCode from android/app/build.gradle"

  local artifact="$ECX_DIST_DIR/eChargeX-${version_name}-${version_code}-${APP_VARIANT}.${ext}"
  cp -f "${outputs[0]}" "$artifact"
  local sha size
  sha="$(sha256sum "$artifact" | awk '{print $1}')"
  size="$(du -h "$artifact" | awk '{print $1}')"
  echo "$sha  $(basename "$artifact")" > "$artifact.sha256"

  ecx_step "Artifact"
  local bt; bt="$(ls -d "$ANDROID_HOME"/build-tools/* 2>/dev/null | sort -V | tail -n1)"
  if [[ "$ext" == apk && -x "$bt/aapt2" ]]; then
    "$bt/aapt2" dump badging "$artifact" 2>/dev/null | grep -E "^(package|sdkVersion|targetSdkVersion|native-code|application-label):" | sed 's/^/    /' || true
  fi
  if [[ "$ext" == apk && -x "$bt/apksigner" ]]; then
    local certs; certs="$("$bt/apksigner" verify --print-certs "$artifact" 2>/dev/null | grep -E "certificate DN|SHA-256" | head -n2 || true)"
    [[ -n "$certs" ]] || ecx_die "apksigner could not verify $artifact"
    sed 's/^/    /' <<<"$certs"
    grep -q "CN=Android Debug" <<<"$certs" && ecx_warn "signed with the DEBUG keystore (preview signing) — not for Play Store upload"
  fi
  ecx_ok "variant    : $APP_VARIANT (api: $EXPO_PUBLIC_API_MODE)"
  ecx_ok "version    : $version_name ($version_code)"
  ecx_ok "abis       : $ECX_ANDROID_ABIS"
  ecx_ok "file       : $artifact"
  ecx_ok "size       : $size"
  ecx_ok "sha256     : $sha"
  ecx_ok "duration   : $(( $(date +%s) - started ))s"
  if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
    { echo "artifact=$artifact"; echo "sha256=$sha"; echo "version=$version_name"; echo "build_number=$version_code"; } >>"$GITHUB_OUTPUT"
  fi
}
