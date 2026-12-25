#!/bin/sh
# eChargeX API — container start command (baked into the image as /usr/local/bin/echargex-start).
#
#  1. PUBLIC_BASE_URL falls back to the URL the hosting platform advertises
#     (Render: RENDER_EXTERNAL_URL, Fly.io: FLY_APP_NAME, Railway: RAILWAY_PUBLIC_DOMAIN).
#  2. DB_BOOTSTRAP_ON_START=true runs the database bootstrap (migrate + seed-if-empty) before the
#     server starts. Needed on hosts without a separate release/pre-deploy step (Render free plan).
#     Run it on ONE instance only: with several replicas use the platform's release / pre-deploy
#     command instead (`echargex-start bootstrap`, see below).
#  3. exec's the API so it receives SIGTERM directly (graceful shutdown).
#
# `echargex-start bootstrap` runs only the bootstrap and exits — use it as a release / pre-deploy
# command (Fly.io release_command, Render paid-plan preDeployCommand, Railway preDeployCommand).
set -eu

run_bootstrap() {
  if [ -f dist/cli/bootstrap.js ]; then
    echo "[echargex-start] running database bootstrap (migrate + seed-if-empty)"
    node dist/cli/bootstrap.js
  else
    # Images built before the bootstrap CLI existed: schema migrations only.
    echo "[echargex-start] dist/cli/bootstrap.js not found — running migrations only"
    node dist/cli/migrate.js
  fi
}

if [ "${1:-}" = "bootstrap" ]; then
  run_bootstrap
  exit 0
fi

if [ -z "${PUBLIC_BASE_URL:-}" ]; then
  if [ -n "${RENDER_EXTERNAL_URL:-}" ]; then
    PUBLIC_BASE_URL="${RENDER_EXTERNAL_URL}"
  elif [ -n "${FLY_APP_NAME:-}" ]; then
    PUBLIC_BASE_URL="https://${FLY_APP_NAME}.fly.dev"
  elif [ -n "${RAILWAY_PUBLIC_DOMAIN:-}" ]; then
    PUBLIC_BASE_URL="https://${RAILWAY_PUBLIC_DOMAIN}"
  fi
  if [ -n "${PUBLIC_BASE_URL:-}" ]; then
    export PUBLIC_BASE_URL
  fi
fi

case "${DB_BOOTSTRAP_ON_START:-false}" in
  true | 1 | yes) run_bootstrap ;;
  *) ;;
esac

exec node dist/main.js "$@"
