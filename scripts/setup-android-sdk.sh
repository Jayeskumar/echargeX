#!/usr/bin/env bash
# =============================================================================
# eChargeX — Android SDK bootstrap (idempotent)
#
# Installs the Android command-line tools and exactly the SDK packages this
# React Native / Expo version needs, derived from the installed node_modules
# (not hard-coded guesses):
#   * compileSdk / buildTools / ndkVersion  ← react-native/gradle/libs.versions.toml
#                                              (the catalog Expo's root-project plugin reads)
#   * CMake                                  ← AGP default (3.22.1) + RN's pinned CMake (3.30.5)
#
# Usage:
#   scripts/setup-android-sdk.sh                 # installs into /opt/android-sdk
#   ANDROID_HOME=$HOME/android-sdk scripts/setup-android-sdk.sh
#   EXTRA_SDK_PACKAGES="platforms;android-36" scripts/setup-android-sdk.sh
#
# After it finishes, export (or add to your shell profile):
#   export ANDROID_HOME=/opt/android-sdk
#   export ANDROID_SDK_ROOT=$ANDROID_HOME
#   export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
#
# Re-running is safe: already-installed packages are skipped by sdkmanager and
# the command-line tools are only downloaded when missing.
# =============================================================================
set -Eeuo pipefail

log()  { printf '\033[1;34m[setup-android-sdk]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[setup-android-sdk] WARN:\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31m[setup-android-sdk] ERROR:\033[0m %s\n' "$*" >&2; exit 1; }
trap 'die "failed at line $LINENO: $BASH_COMMAND"' ERR

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
export ANDROID_HOME ANDROID_SDK_ROOT="$ANDROID_HOME"
REPO_URL="https://dl.google.com/android/repository"
# Fallback build of the command-line tools if the repository manifest can't be parsed.
CMDLINE_TOOLS_FALLBACK_ZIP="commandlinetools-linux-17093898_latest.zip"

command -v java  >/dev/null || die "java not found (JDK 17+ required; JDK 17 or 21 recommended)"
command -v curl  >/dev/null || die "curl not found"
command -v unzip >/dev/null || die "unzip not found"

case "$(uname -s)" in
  Linux)  HOST_OS=linux ;;
  Darwin) HOST_OS=mac ;;
  *) die "unsupported host OS $(uname -s) — use Android Studio's SDK manager instead" ;;
esac

# ---------------------------------------------------------------------------
# 1. Resolve required versions from node_modules
# ---------------------------------------------------------------------------
RN_CATALOG="$REPO_ROOT/node_modules/react-native/gradle/libs.versions.toml"
toml_get() { # toml_get <key> <default>
  local v=""
  if [[ -f "$RN_CATALOG" ]]; then
    v="$(sed -n -E "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*\"([^\"]+)\".*/\1/p" "$RN_CATALOG" | head -n1)"
  fi
  printf '%s' "${v:-$2}"
}
[[ -f "$RN_CATALOG" ]] || warn "$RN_CATALOG not found (run npm ci first?) — using built-in defaults"

COMPILE_SDK="${COMPILE_SDK:-$(toml_get compileSdk 37)}"
BUILD_TOOLS="${BUILD_TOOLS:-$(toml_get buildTools 37.0.0)}"
NDK_VERSION="${NDK_VERSION:-$(toml_get ndkVersion 27.1.12297006)}"
# AGP's default CMake is 3.22.1 (used by the app's new-architecture C++ glue and most libraries);
# 3.30.5 is the version react-native pins for ReactAndroid when built from source.
CMAKE_VERSIONS="${CMAKE_VERSIONS:-3.22.1 3.30.5}"

# Since API 36.1 Google publishes platforms with a minor version ("android-37.0").
# compileSdk = 37 resolves to "android-37.0" when there's no plain "android-37" package.
platform_pkg_for() {
  local api="$1"
  if [[ "$api" == *.* ]]; then printf 'platforms;android-%s' "$api"; return; fi
  if (( api >= 37 )); then printf 'platforms;android-%s.0' "$api"; else printf 'platforms;android-%s' "$api"; fi
}
PLATFORM_PKG="$(platform_pkg_for "$COMPILE_SDK")"

PACKAGES=(
  "platform-tools"
  "$PLATFORM_PKG"
  "build-tools;$BUILD_TOOLS"
  "ndk;$NDK_VERSION"
)
for c in $CMAKE_VERSIONS; do PACKAGES+=("cmake;$c"); done
# shellcheck disable=SC2206
[[ -n "${EXTRA_SDK_PACKAGES:-}" ]] && PACKAGES+=(${EXTRA_SDK_PACKAGES})

log "ANDROID_HOME = $ANDROID_HOME"
log "compileSdk=$COMPILE_SDK buildTools=$BUILD_TOOLS ndk=$NDK_VERSION cmake=[$CMAKE_VERSIONS]"

# ---------------------------------------------------------------------------
# 2. Command-line tools (sdkmanager)
# ---------------------------------------------------------------------------
mkdir -p "$ANDROID_HOME" 2>/dev/null || die "cannot create $ANDROID_HOME (run with sudo or set ANDROID_HOME to a writable path)"
[[ -w "$ANDROID_HOME" ]] || die "$ANDROID_HOME is not writable"

SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
if [[ -x "$SDKMANAGER" ]]; then
  log "command-line tools already present ($("$SDKMANAGER" --version 2>/dev/null | tail -n1))"
else
  TMP_DIR="$(mktemp -d)"
  # shellcheck disable=SC2064
  trap "rm -rf '$TMP_DIR'" EXIT

  log "resolving latest command-line tools from $REPO_URL/repository2-3.xml"
  ZIP_NAME=""; ZIP_SHA1=""
  if curl -fsSL --retry 3 -o "$TMP_DIR/repo.xml" "$REPO_URL/repository2-3.xml"; then
    # Extract the <archive> for host-os=$HOST_OS inside the cmdline-tools;latest package.
    BLOCK="$(awk '/<remotePackage path="cmdline-tools;latest"/,/<\/remotePackage>/' "$TMP_DIR/repo.xml")"
    ZIP_NAME="$(grep -o "commandlinetools-${HOST_OS}[-_a-z0-9]*_latest.zip" <<<"$BLOCK" | head -n1 || true)"
    if [[ "$HOST_OS" == mac && "$(uname -m)" == arm64 ]]; then
      ZIP_NAME="$(grep -o 'commandlinetools-mac_arm64-[0-9]*_latest.zip' <<<"$BLOCK" | head -n1 || true)"
    fi
    if [[ -n "$ZIP_NAME" ]]; then
      ZIP_SHA1="$(grep -B3 "$ZIP_NAME" <<<"$BLOCK" | sed -n -E 's/.*<checksum type="sha1">([0-9a-f]+)<.*/\1/p' | head -n1 || true)"
    fi
  fi
  if [[ -z "$ZIP_NAME" ]]; then
    warn "could not parse repository manifest — falling back to $CMDLINE_TOOLS_FALLBACK_ZIP"
    ZIP_NAME="${CMDLINE_TOOLS_FALLBACK_ZIP/linux/$HOST_OS}"
  fi

  log "downloading $ZIP_NAME"
  curl -fSL --retry 3 --progress-bar -o "$TMP_DIR/cmdline-tools.zip" "$REPO_URL/$ZIP_NAME"
  if [[ -n "$ZIP_SHA1" ]]; then
    echo "$ZIP_SHA1  $TMP_DIR/cmdline-tools.zip" | sha1sum -c --quiet - || die "sha1 mismatch for $ZIP_NAME"
    log "sha1 verified ($ZIP_SHA1)"
  fi
  unzip -q "$TMP_DIR/cmdline-tools.zip" -d "$TMP_DIR/unzipped"
  rm -rf "$ANDROID_HOME/cmdline-tools/latest"
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  mv "$TMP_DIR/unzipped/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  log "installed command-line tools → $ANDROID_HOME/cmdline-tools/latest"
fi

# ---------------------------------------------------------------------------
# 3. Licenses + packages
# ---------------------------------------------------------------------------
# sdkmanager honours JAVA_TOOL_OPTIONS (proxy/truststore) automatically.
log "accepting SDK licenses"
set +o pipefail
yes 2>/dev/null | "$SDKMANAGER" --sdk_root="$ANDROID_HOME" --licenses >/dev/null
set -o pipefail

missing=()
for p in "${PACKAGES[@]}"; do
  dir="$ANDROID_HOME/${p//;//}"
  if [[ -f "$dir/package.xml" || -f "$dir/source.properties" ]]; then
    log "✓ $p (already installed)"
  else
    missing+=("$p")
  fi
done

if (( ${#missing[@]} )); then
  log "installing: ${missing[*]}"
  "$SDKMANAGER" --sdk_root="$ANDROID_HOME" --install "${missing[@]}" | grep -v -E '^\[=*' || true
  for p in "${missing[@]}"; do
    dir="$ANDROID_HOME/${p//;//}"
    [[ -f "$dir/package.xml" || -f "$dir/source.properties" ]] || die "package '$p' did not install"
  done
fi

# ---------------------------------------------------------------------------
# 4. Summary
# ---------------------------------------------------------------------------
log "installed packages:"
"$SDKMANAGER" --sdk_root="$ANDROID_HOME" --list_installed 2>/dev/null | sed -n '/Installed packages:/,$p' | sed 's/^/    /'

cat <<EOF

Android SDK ready. Add this to your shell (or CI env):

  export ANDROID_HOME=$ANDROID_HOME
  export ANDROID_SDK_ROOT=$ANDROID_HOME
  export PATH="\$ANDROID_HOME/cmdline-tools/latest/bin:\$ANDROID_HOME/platform-tools:\$PATH"

EOF
# When run inside GitHub Actions, persist for later steps.
if [[ -n "${GITHUB_ENV:-}" ]]; then
  { echo "ANDROID_HOME=$ANDROID_HOME"; echo "ANDROID_SDK_ROOT=$ANDROID_HOME"; } >>"$GITHUB_ENV"
  { echo "$ANDROID_HOME/cmdline-tools/latest/bin"; echo "$ANDROID_HOME/platform-tools"; } >>"${GITHUB_PATH:-/dev/null}"
fi
