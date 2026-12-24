#!/usr/bin/env bash
# =============================================================================
# eChargeX — build an Android App Bundle (.aab) for Google Play.
#
#   ECX_UPLOAD_STORE_FILE=/secure/upload.jks ECX_UPLOAD_STORE_PASSWORD=… \
#   ECX_UPLOAD_KEY_ALIAS=upload ECX_UPLOAD_KEY_PASSWORD=… \
#   APP_BUILD_NUMBER=42 EXPO_PUBLIC_API_MODE=http EXPO_PUBLIC_API_BASE_URL=https://api.example.com/v1 \
#     scripts/build-android-aab.sh
#
# Defaults: APP_VARIANT=production, ABIs arm64-v8a,armeabi-v7a (Play serves per-ABI splits),
# and an upload keystore is REQUIRED (ECX_REQUIRE_RELEASE_SIGNING=true). For a throw-away test
# bundle signed with the debug key set ECX_ALLOW_PREVIEW_SIGNING=1.
# Output: dist/eChargeX-<version>-<buildNumber>-<variant>.aab (+ .sha256)
# Docs: docs/operations/android-build.md (Play App Signing)
# =============================================================================
set -Eeuo pipefail
# shellcheck source=lib/android-build-common.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/android-build-common.sh"
trap 'ecx_die "failed at ${BASH_SOURCE[0]}:$LINENO: $BASH_COMMAND"' ERR
ecx_android_build aab "$@"
