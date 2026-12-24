#!/usr/bin/env bash
# =============================================================================
# eChargeX — build an installable Android APK in one command.
#
#   scripts/build-android-apk.sh                       # preview APK, mock API, arm64-v8a + armeabi-v7a
#   APP_VARIANT=production EXPO_PUBLIC_API_MODE=http \
#     EXPO_PUBLIC_API_BASE_URL=https://api.example.com/v1 scripts/build-android-apk.sh --abis arm64-v8a
#
# Steps: preflight (Node/JDK/ANDROID_HOME) → build packages/shared → expo prebuild --clean →
#        ./gradlew assembleRelease → dist/eChargeX-<version>-<buildNumber>-<variant>.apk (+ .sha256)
# Run with --help for all options and environment variables. Docs: docs/operations/android-build.md
# =============================================================================
set -Eeuo pipefail
# shellcheck source=lib/android-build-common.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/android-build-common.sh"
trap 'ecx_die "failed at ${BASH_SOURCE[0]}:$LINENO: $BASH_COMMAND"' ERR
ecx_android_build apk "$@"
