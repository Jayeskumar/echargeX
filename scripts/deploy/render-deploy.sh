#!/usr/bin/env bash
# eChargeX — deploy the API + PostgreSQL to Render through Render's public REST API (api.render.com/v1).
#
#   RENDER_API_KEY=rnd_… scripts/deploy/render-deploy.sh            # create or update, deploy, wait
#   RENDER_API_KEY=rnd_… scripts/deploy/render-deploy.sh --dry-run  # read-only: show what would happen
#
# Idempotent: the database and the web service are looked up BY NAME in the workspace and reused;
# env vars are upserted (an existing JWT_ACCESS_SECRET is never rotated). Needs only curl + jq
# (+ openssl or /dev/urandom for the JWT secret). The API key is never printed nor passed on a
# command line (curl reads the header from a file descriptor).
#
# Prerequisites (one-time, in the Render dashboard — cannot be done through the API):
#   1. Account → API keys → Create API key  → export RENDER_API_KEY.
#   2. Connect GitHub to Render (Account settings → Git → GitHub, or "New → Web Service → Connect
#      GitHub") and grant the Render GitHub app access to the repository below. Without it service
#      creation fails with an error about the repository not being accessible.
#
# Optional environment (defaults in brackets):
#   RENDER_OWNER_ID      workspace/owner id (usr-… / tea-…); required if the key sees several [auto]
#   REPO_URL             [https://github.com/Jayeskumar/echargeX]
#   BRANCH               [claude/festive-franklin-bfskoz]  — switch to main after merging
#   RENDER_REGION        [singapore]          SERVICE_NAME [echargex-api]   DB_NAME [echargex-db]
#   WEB_PLAN             [free]               DB_PLAN [free]                PG_VERSION [16]
#   BOOTSTRAP_SEED       [true]  seed demo data (incl. demo accounts, password Demo@1234) when no users
#   CORS_ORIGINS         [http://localhost:8081,http://localhost:19006]
#   PUBLIC_BASE_URL      [unset → the container uses RENDER_EXTERNAL_URL]
#   DEPLOY_TIMEOUT_SECS  [1800]
#
# Fields marked "UNVERIFIED" below are written from knowledge of the Render API but have not been
# exercised against a live account yet; adjust them if Render answers 400 (the error body is shown).
# Docs: docs/operations/deploy.md
set -euo pipefail

API="${RENDER_API_BASE:-https://api.render.com/v1}" # override only for local testing against a mock
REPO_URL="${REPO_URL:-https://github.com/Jayeskumar/echargeX}"
BRANCH="${BRANCH:-claude/festive-franklin-bfskoz}"
RENDER_REGION="${RENDER_REGION:-singapore}"
SERVICE_NAME="${SERVICE_NAME:-echargex-api}"
DB_NAME="${DB_NAME:-echargex-db}"
WEB_PLAN="${WEB_PLAN:-free}"
DB_PLAN="${DB_PLAN:-free}"
PG_VERSION="${PG_VERSION:-16}"
BOOTSTRAP_SEED="${BOOTSTRAP_SEED:-true}"
CORS_ORIGINS="${CORS_ORIGINS:-http://localhost:8081,http://localhost:19006}"
PUBLIC_BASE_URL="${PUBLIC_BASE_URL:-}"
DEPLOY_TIMEOUT_SECS="${DEPLOY_TIMEOUT_SECS:-1800}"
DRY_RUN=0

log() { printf '\033[1;34m▸\033[0m %s\n' "$*" >&2; }
ok() { printf '\033[1;32m✔\033[0m %s\n' "$*" >&2; }
warn() { printf '\033[1;33m!\033[0m %s\n' "$*" >&2; }
die() {
  printf '\033[1;31m✖\033[0m %s\n' "$*" >&2
  exit 1
}

usage() { sed -n '2,31p' "$0" | sed 's/^# \{0,1\}//'; }

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    -h | --help)
      usage
      exit 0
      ;;
    *) die "unknown argument: $arg (see --help)" ;;
  esac
done

command -v curl >/dev/null || die "curl is required"
command -v jq >/dev/null || die "jq is required"
[[ -n "${RENDER_API_KEY:-}" ]] || die "RENDER_API_KEY is not set (Render dashboard → Account settings → API keys)"

WORK="$(mktemp -d)"
chmod 700 "$WORK"
trap 'rm -rf "$WORK"' EXIT

# api METHOD PATH [JSON_BODY] → prints the response body; returns 1 (with a readable error) on non-2xx.
# The body is passed via a 0600 temp file (it can contain DATABASE_URL / the JWT secret).
api() {
  local method="$1" path="$2" body="${3-}" code
  local -a args=(-sS -X "$method" -o "$WORK/resp.json" -w '%{http_code}' -H 'Accept: application/json' --connect-timeout 15 --max-time 120)
  if [[ "$method" == GET ]]; then args+=(--retry 3 --retry-delay 2 --retry-connrefused); fi
  if [[ -n "$body" ]]; then
    (umask 077 && printf '%s' "$body" >"$WORK/body.json")
    args+=(-H 'Content-Type: application/json' --data-binary "@$WORK/body.json")
  fi
  if ! code="$(curl "${args[@]}" -K <(printf 'header = "Authorization: Bearer %s"\n' "$RENDER_API_KEY") "$API$path")"; then
    rm -f "$WORK/body.json"
    printf '\033[1;31m✖\033[0m network error calling Render API: %s %s\n' "$method" "$path" >&2
    return 1
  fi
  rm -f "$WORK/body.json"
  if [[ "$code" -lt 200 || "$code" -ge 300 ]]; then
    local msg
    msg="$(jq -r '.message // .error // tostring' "$WORK/resp.json" 2>/dev/null || head -c 500 "$WORK/resp.json")"
    printf '\033[1;31m✖\033[0m Render API %s %s → HTTP %s: %s\n' "$method" "$path" "$code" "${msg:0:600}" >&2
    case "$code" in
      401) printf '  The API key was rejected — check RENDER_API_KEY.\n' >&2 ;;
      402) printf '  Payment/plan limit — e.g. only one free Postgres per workspace; delete it or use DB_PLAN=basic_256mb.\n' >&2 ;;
      403) printf '  The key has no access to this workspace (RENDER_OWNER_ID?).\n' >&2 ;;
    esac
    return 1
  fi
  cat "$WORK/resp.json"
}

mutate() { # like api, but skipped in --dry-run
  if ((DRY_RUN)); then
    log "[dry-run] would call $1 $2"
    echo '{}'
    return 0
  fi
  api "$@"
}

urlenc() { jq -rn --arg v "$1" '$v|@uri'; }

gen_secret() {
  if command -v openssl >/dev/null; then
    openssl rand -base64 48 | tr -d '\n'
  else
    head -c 48 /dev/urandom | base64 | tr -d '\n'
  fi
}

# --- 1. workspace / owner --------------------------------------------------------------------------
log "Looking up Render workspace"
owners="$(api GET "/owners?limit=100")" || die "could not list workspaces"
if [[ -n "${RENDER_OWNER_ID:-}" ]]; then
  OWNER_ID="$RENDER_OWNER_ID"
  jq -e --arg id "$OWNER_ID" 'map(.owner.id) | index($id) != null' <<<"$owners" >/dev/null ||
    die "RENDER_OWNER_ID=$OWNER_ID is not visible to this API key"
else
  count="$(jq 'length' <<<"$owners")"
  if [[ "$count" -eq 0 ]]; then die "the API key sees no workspace"; fi
  if [[ "$count" -gt 1 ]]; then
    warn "This API key sees $count workspaces — choose one with RENDER_OWNER_ID=…:"
    jq -r '.[].owner | "    \(.id)  \(.name)  (\(.type // "?"))  \(.email // "")"' <<<"$owners" >&2
    exit 1
  fi
  OWNER_ID="$(jq -r '.[0].owner.id' <<<"$owners")"
fi
ok "Workspace: $(jq -r --arg id "$OWNER_ID" '.[] | select(.owner.id == $id) | .owner.name' <<<"$owners") ($OWNER_ID)"

# --- 2. PostgreSQL -----------------------------------------------------------------------------------
log "Looking up PostgreSQL '$DB_NAME'"
pgs="$(api GET "/postgres?name=$(urlenc "$DB_NAME")&ownerId=$(urlenc "$OWNER_ID")&limit=100")" || die "could not list databases"
DB_ID="$(jq -r --arg n "$DB_NAME" '[.[] | (.postgres // .) | select(.name == $n)][0].id // empty' <<<"$pgs")"
if [[ -n "$DB_ID" ]]; then
  db_region="$(jq -r --arg n "$DB_NAME" '[.[] | (.postgres // .) | select(.name == $n)][0].region // empty' <<<"$pgs")"
  ok "Reusing database $DB_ID (region ${db_region:-?})"
  if [[ -n "$db_region" && "$db_region" != "$RENDER_REGION" ]]; then
    warn "database region '$db_region' ≠ RENDER_REGION '$RENDER_REGION' — the internal URL only works within one region"
  fi
else
  log "Creating PostgreSQL $PG_VERSION '$DB_NAME' ($DB_PLAN, $RENDER_REGION)"
  # UNVERIFIED: field names `version`, `databaseName`, `databaseUser`, `ipAllowList`, plan id "free".
  body="$(jq -n --arg name "$DB_NAME" --arg owner "$OWNER_ID" --arg plan "$DB_PLAN" --arg region "$RENDER_REGION" --arg ver "$PG_VERSION" \
    '{name: $name, ownerId: $owner, plan: $plan, region: $region, version: $ver,
      databaseName: "echargex", databaseUser: "echargex", ipAllowList: []}')"
  created="$(mutate POST "/postgres" "$body")" || die "could not create the database"
  DB_ID="$(jq -r '(.postgres // .).id // empty' <<<"$created")"
  if ((DRY_RUN)); then DB_ID="${DB_ID:-dpg-dry-run}"; fi
  [[ -n "$DB_ID" ]] || die "database created but no id in the response"
  ok "Database $DB_ID requested"
fi

if ((DRY_RUN == 0)); then
  log "Waiting for the database to become available"
  deadline=$((SECONDS + 900))
  while :; do
    st="$(api GET "/postgres/$DB_ID" | jq -r '(.postgres // .).status // "unknown"')" || st="unknown"
    [[ "$st" == available ]] && break
    ((SECONDS < deadline)) || die "database $DB_ID still '$st' after 15 min"
    log "  database status: $st"
    sleep "${ECX_POLL_SECS:-10}"
  done
  ok "Database available"
  conn="$(api GET "/postgres/$DB_ID/connection-info")" || die "could not read connection info"
  DATABASE_URL="$(jq -r '.internalConnectionString // empty' <<<"$conn")"
  [[ "$DATABASE_URL" =~ ^postgres(ql)?:// ]] || die "no internalConnectionString in connection-info response"
  unset conn
else
  DATABASE_URL="postgres://dry-run"
fi

# --- 3. env vars ---------------------------------------------------------------------------------------
# Upserted on every run. DATABASE_URL = INTERNAL connection string → DATABASE_SSL=false.
env_json="$(jq -n \
  --arg db "$DATABASE_URL" --arg seed "$BOOTSTRAP_SEED" --arg cors "$CORS_ORIGINS" --arg pub "$PUBLIC_BASE_URL" '
  [ {key: "NODE_ENV", value: "production"},
    {key: "DATABASE_URL", value: $db},
    {key: "DATABASE_SSL", value: "false"},
    {key: "DATABASE_POOL_MAX", value: "5"},
    {key: "DB_BOOTSTRAP_ON_START", value: "true"},
    {key: "BOOTSTRAP_SEED", value: $seed},
    {key: "CORS_ORIGINS", value: $cors},
    {key: "TRUST_PROXY_HOPS", value: "1"},
    {key: "LOG_LEVEL", value: "info"},
    {key: "LOG_PRETTY", value: "false"},
    {key: "SWAGGER_ENABLED", value: "true"},
    {key: "NODE_OPTIONS", value: "--enable-source-maps --max-old-space-size=384"}
  ] + (if $pub == "" then [] else [{key: "PUBLIC_BASE_URL", value: $pub}] end)')"
unset DATABASE_URL

# --- 4. web service ------------------------------------------------------------------------------------
log "Looking up web service '$SERVICE_NAME'"
svcs="$(api GET "/services?name=$(urlenc "$SERVICE_NAME")&ownerId=$(urlenc "$OWNER_ID")&limit=100")" || die "could not list services"
SERVICE_ID="$(jq -r --arg n "$SERVICE_NAME" '[.[] | (.service // .) | select(.name == $n)][0].id // empty' <<<"$svcs")"
DEPLOY_ID=""

if [[ -z "$SERVICE_ID" ]]; then
  log "Creating Docker web service '$SERVICE_NAME' from $REPO_URL@$BRANCH ($WEB_PLAN, $RENDER_REGION)"
  env_create="$(jq --arg jwt "$(gen_secret)" '. + [{key: "JWT_ACCESS_SECRET", value: $jwt}]' <<<"$env_json")"
  # UNVERIFIED: `autoDeploy` "yes"/"no" enum, `serviceDetails.runtime` (older API: `env`),
  # `envSpecificDetails.{dockerfilePath,dockerContext}`, `healthCheckPath`, `numInstances`.
  body="$(jq -n --arg name "$SERVICE_NAME" --arg owner "$OWNER_ID" --arg repo "$REPO_URL" --arg branch "$BRANCH" \
    --arg plan "$WEB_PLAN" --arg region "$RENDER_REGION" --argjson env "$env_create" '
    { type: "web_service", name: $name, ownerId: $owner, repo: $repo, branch: $branch, autoDeploy: "yes",
      envVars: $env,
      serviceDetails: {
        runtime: "docker", plan: $plan, region: $region, numInstances: 1,
        healthCheckPath: "/health/ready",
        pullRequestPreviewsEnabled: "no",
        envSpecificDetails: { dockerfilePath: "./apps/api/Dockerfile", dockerContext: "." }
      } }')"
  unset env_create
  created="$(mutate POST "/services" "$body")" ||
    die "could not create the service — is the Render GitHub app connected and allowed to access $REPO_URL?"
  unset body
  SERVICE_ID="$(jq -r '(.service // .).id // empty' <<<"$created")"
  DEPLOY_ID="$(jq -r '.deployId // empty' <<<"$created")"
  if ((DRY_RUN)); then SERVICE_ID="${SERVICE_ID:-srv-dry-run}"; fi
  [[ -n "$SERVICE_ID" ]] || die "service created but no id in the response"
  ok "Service $SERVICE_ID created (the first deploy starts automatically)"
else
  ok "Reusing service $SERVICE_ID"
  log "Updating branch / Docker settings"
  # UNVERIFIED: PATCH /services/{id} accepting branch + serviceDetails.envSpecificDetails.
  body="$(jq -n --arg branch "$BRANCH" --arg repo "$REPO_URL" '
    { repo: $repo, branch: $branch, autoDeploy: "yes",
      serviceDetails: { healthCheckPath: "/health/ready",
        envSpecificDetails: { dockerfilePath: "./apps/api/Dockerfile", dockerContext: "." } } }')"
  mutate PATCH "/services/$SERVICE_ID" "$body" >/dev/null || die "could not update the service"

  log "Upserting environment variables"
  existing="$(api GET "/services/$SERVICE_ID/env-vars?limit=100")" || die "could not list env vars"
  if ! jq -e 'map((.envVar // .).key) | index("JWT_ACCESS_SECRET") != null' <<<"$existing" >/dev/null; then
    env_json="$(jq --arg jwt "$(gen_secret)" '. + [{key: "JWT_ACCESS_SECRET", value: $jwt}]' <<<"$env_json")"
    log "  JWT_ACCESS_SECRET missing — generating one"
  fi
  while IFS= read -r item; do
    key="$(jq -r '.key' <<<"$item")"
    # PUT /services/{id}/env-vars/{key} {"value": …} adds or updates a single variable.
    mutate PUT "/services/$SERVICE_ID/env-vars/$(urlenc "$key")" "$(jq -c '{value: .value}' <<<"$item")" >/dev/null ||
      die "could not set $key"
    log "  set $key"
  done < <(jq -c '.[]' <<<"$env_json")

  log "Triggering a deploy"
  dep="$(mutate POST "/services/$SERVICE_ID/deploys" '{"clearCache":"do_not_clear"}')" || die "could not trigger a deploy"
  DEPLOY_ID="$(jq -r '(.deploy // .).id // empty' <<<"$dep")"
fi
unset env_json

if ((DRY_RUN)); then
  ok "Dry run finished — nothing was changed."
  exit 0
fi

# --- 5. wait for the deploy ---------------------------------------------------------------------------
if [[ -z "$DEPLOY_ID" ]]; then
  sleep 5
  DEPLOY_ID="$(api GET "/services/$SERVICE_ID/deploys?limit=1" | jq -r '.[0] | (.deploy // .).id // empty')" || true
fi
[[ -n "$DEPLOY_ID" ]] || die "could not determine the deploy id — check https://dashboard.render.com/web/$SERVICE_ID"

log "Waiting for deploy $DEPLOY_ID (Docker build + DB bootstrap; usually 5–10 min)"
deadline=$((SECONDS + DEPLOY_TIMEOUT_SECS))
last=""
while :; do
  st="$(api GET "/services/$SERVICE_ID/deploys/$DEPLOY_ID" | jq -r '(.deploy // .).status // "unknown"')" || st="unknown"
  if [[ "$st" != "$last" ]]; then
    log "  deploy status: $st"
    last="$st"
  fi
  case "$st" in
    live) break ;;
    build_failed | update_failed | pre_deploy_failed | canceled | deactivated)
      die "deploy ended as '$st' — logs: https://dashboard.render.com/web/$SERVICE_ID/deploys/$DEPLOY_ID"
      ;;
  esac
  ((SECONDS < deadline)) || die "deploy still '$st' after ${DEPLOY_TIMEOUT_SECS}s — https://dashboard.render.com/web/$SERVICE_ID"
  sleep "${ECX_POLL_SECS:-15}"
done
ok "Deploy is live"

# --- 6. public URL + smoke test ----------------------------------------------------------------------
URL="$(api GET "/services/$SERVICE_ID" | jq -r '(.service // .).serviceDetails.url // empty')" || URL=""
[[ -n "$URL" ]] || die "deploy is live but the service has no public URL in the API response"
URL="${URL%/}"

log "Smoke test: $URL/health/ready"
healthy=0
for _ in $(seq 1 12); do
  if curl -fsS --max-time 20 "$URL/health/ready" >"$WORK/health.json" 2>/dev/null; then
    healthy=1
    break
  fi
  sleep "${ECX_POLL_SECS:-10}"
done
if ((healthy)); then
  ok "Healthy: $(jq -c '.info // .' "$WORK/health.json" 2>/dev/null || cat "$WORK/health.json")"
else
  warn "$URL/health/ready did not answer 200 yet (free instances can take ~1 min to wake) — check the service logs"
fi

cat <<EOF

  eChargeX API is deployed on Render
    Base URL   : $URL/v1
    Swagger UI : $URL/docs
    Health     : $URL/health/ready
    Dashboard  : https://dashboard.render.com/web/$SERVICE_ID

  Live Android APK against this backend:
    EXPO_PUBLIC_API_MODE=http EXPO_PUBLIC_API_BASE_URL=$URL/v1 scripts/build-android-apk.sh

EOF
printf '%s\n' "$URL"
