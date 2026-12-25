# Deploying the API (hosted cloud)

The backend (`apps/api`, NestJS + PostgreSQL 16/PostGIS 3) ships as **one Docker image** built from
`apps/api/Dockerfile` with the **repository root as build context** (the API depends on
`packages/shared` through a `file:` dependency). The same image runs on every target below.

| Target | Effort | Cost | Files |
|---|---|---|---|
| **Render** (recommended first deploy) | 1 click (Blueprint) or 1 command (`scripts/deploy/render-deploy.sh`) | free tier (sleeps when idle, DB expires after 30 days) | `render.yaml` |
| Fly.io + Neon/Supabase Postgres | ~4 commands | pay-as-you-go; Neon free tier | `fly.toml` |
| Railway | 1 click + PostGIS template | usage-based | `railway.json` |
| Any VPS (Docker) | `docker compose --profile prod up -d` | the VM | `apps/api/docker-compose.yml` |
| GHCR image for any container host | GitHub Actions *Deploy API* | free for public/private packages within limits | `.github/workflows/deploy-api.yml` |

## How the container starts

`CMD` is `/usr/local/bin/echargex-start` ([`scripts/deploy/api-start.sh`](../../scripts/deploy/api-start.sh)):

1. `PUBLIC_BASE_URL` (advertised in OpenAPI) falls back to the platform URL: `RENDER_EXTERNAL_URL`,
   `https://$FLY_APP_NAME.fly.dev` or `https://$RAILWAY_PUBLIC_DOMAIN`.
2. `DB_BOOTSTRAP_ON_START=true` → runs the DB bootstrap (`dist/cli/bootstrap.js` = migrate +
   seed-if-empty; falls back to `dist/cli/migrate.js` on images that predate it) before the server.
   Use it only with **one** instance (Render free plan). Hosts with a release step run
   `echargex-start bootstrap` instead (Fly `release_command`, Railway / Render paid `preDeployCommand`).
3. `exec node dist/main.js` (receives SIGTERM → graceful drain).

Health checks: `GET /health/live` (process up) and `GET /health/ready` (PostgreSQL + PostGIS reachable,
returns the PostGIS version). Platforms are configured with `/health/ready`.

PostGIS: migration `0000_extensions.sql` runs `CREATE EXTENSION IF NOT EXISTS postgis / pg_trgm /
citext`. The database user must be allowed to create these extensions (true for Render, Neon,
Supabase, the `postgis/postgis` image). Plain PostgreSQL without PostGIS packages (e.g. Railway's
default Postgres) fails at this step — use a PostGIS-enabled instance.

### Required / important environment

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | `postgres://…` (secret) |
| `DATABASE_SSL` | `false` for private/internal URLs (Render internal, compose); `true` for public endpoints (Neon, Supabase) — TLS **with certificate verification** |
| `JWT_ACCESS_SECRET` | ≥ 32 random chars (secret; `openssl rand -base64 48`; Render generates it) |
| `DB_BOOTSTRAP_ON_START` | `true` only on single-instance hosts without a release step |
| `BOOTSTRAP_SEED` | `true` (default) → the bootstrap loads the demo dataset **only when the `users` table is empty** (demo accounts, password `Demo@1234`). Set `false` before real users sign up |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | default `true` (verify the server certificate); `false` only for providers with non-public CAs |
| `DEMO_CHARGING_SPEEDUP` | simulated charging clock; defaults to `1` in production, `12` makes demo sessions fill quickly |
| `TRUST_PROXY_HOPS` | `1` behind the platform proxy / Caddy |
| `CORS_ORIGINS` | browser origins only (native apps send no `Origin`) |
| `PORT` | injected by Render (10000) / set to 8080 on Fly; the API reads it |

Full list: `apps/api/.env.example`, validated by `apps/api/src/config/env.ts`.

## 1. Render

### Prerequisites (user, one-time — the lead cannot do these without the account owner)

1. Create a Render account (GitHub sign-in is easiest).
2. **Connect GitHub to Render and grant the Render GitHub app access to `Jayeskumar/echargeX`**
   (Account settings → Git / GitHub → *Configure* → select the repository). Required for both paths.
3. For the scripted path: Account settings → **API Keys** → *Create API key*. Hand it to whoever runs
   the script as `RENDER_API_KEY` (never commit it, never paste it in chat logs).
4. The branch referenced below must be **pushed** (Render builds from GitHub, not from a local tree).

### Option A — Blueprint (one click)

Dashboard → **New → Blueprint** → select the repo and branch `claude/festive-franklin-bfskoz` →
*Apply*. Render creates `echargex-db` (PostgreSQL 16, free, Singapore) and `echargex-api` (Docker,
free, Singapore), wires `DATABASE_URL` (internal URL) and generates `JWT_ACCESS_SECRET`.

> After merging to `main`, change `branch:` in `render.yaml` (and `BRANCH` for the script) to `main`.

### Option B — script (one command, idempotent)

```bash
export RENDER_API_KEY=rnd_xxx          # from the user; not echoed by the script
scripts/deploy/render-deploy.sh --dry-run   # read-only: shows workspace / what would be created
scripts/deploy/render-deploy.sh             # create-or-update DB + service, deploy, wait, smoke test
```

It finds the workspace (set `RENDER_OWNER_ID` if the key sees several), creates or reuses
`echargex-db` and `echargex-api` **by name**, upserts env vars (never rotates an existing
`JWT_ACCESS_SECRET`), triggers a deploy, polls until `live`, checks `/health/ready` and prints the
public URL plus the live-APK command. Overrides: `BRANCH`, `REPO_URL`, `RENDER_REGION`, `WEB_PLAN`,
`DB_PLAN`, `BOOTSTRAP_SEED`, `CORS_ORIGINS`, `PUBLIC_BASE_URL` (see `--help`).
Request fields not yet exercised against a live account are marked `UNVERIFIED` in the script; on a
400 the script prints Render's error message.

### Free-plan caveats

- The web service **sleeps after ~15 min idle**; the first request then takes ~30–60 s. The mobile
  app's first call may time out once — retry, or upgrade to *Starter* (always on).
- **Free PostgreSQL expires 30 days after creation** (one free DB per workspace). Upgrade
  (`DB_PLAN=basic_256mb` or in the dashboard) before relying on the data.
- No pre-deploy command on free web services → bootstrap runs at container start
  (`DB_BOOTSTRAP_ON_START=true`). On paid plans set `preDeployCommand:
  /usr/local/bin/echargex-start bootstrap` and `DB_BOOTSTRAP_ON_START=false`.
- Custom domain: Settings → Custom Domains (`api.<domain>` CNAME), then set `PUBLIC_BASE_URL`.

## 2. Fly.io + Neon (or Supabase)

1. Neon: create a project in **AWS ap-southeast-1 (Singapore)** or ap-south-1 (Mumbai), run
   `CREATE EXTENSION IF NOT EXISTS postgis;` once in the SQL editor (the migration does it too), copy
   the connection string (use the *direct*, not the pooled, URL for migrations).
   Supabase works the same way but its server certificate is **not** publicly trusted — add
   Supabase's root CA via `NODE_EXTRA_CA_CERTS` (or, less safely, `DATABASE_SSL_REJECT_UNAUTHORIZED=false`),
   or prefer Neon, since `DATABASE_SSL=true` verifies certificates.
2. From the repo root:

```bash
fly auth login
fly launch --no-deploy --copy-config --name echargex-api --region sin   # or edit `app` in fly.toml
fly secrets set JWT_ACCESS_SECRET="$(openssl rand -base64 48)" DATABASE_URL='postgres://…neon.tech/neondb?sslmode=require'
fly deploy                 # builds apps/api/Dockerfile; release_command runs the DB bootstrap
fly status && curl https://echargex-api.fly.dev/health/ready
```

`fly.toml` scales to zero when idle (`auto_stop_machines = "stop"`); set `min_machines_running = 1`
to avoid cold starts.

## 3. Railway

New Project → *Deploy from GitHub repo* (root directory = repo root; `railway.json` selects
`apps/api/Dockerfile`, health check and the pre-deploy bootstrap). Add a **PostGIS** database
(template "PostGIS"; the default Postgres lacks the extension), then set `DATABASE_URL`
(reference variable), `DATABASE_SSL=false` for the private URL, `JWT_ACCESS_SECRET`,
`NODE_ENV=production`, `BOOTSTRAP_SEED`, `TRUST_PROXY_HOPS=1`, and generate a public domain.
*(The `preDeployCommand` field of `railway.json` is untested.)*

## 4. Any VPS (Docker Compose `prod` profile)

Ubuntu 24.04 with Docker Engine + Compose plugin, a DNS record `api.<domain>` → the VM, ports 80/443 open.

```bash
git clone https://github.com/Jayeskumar/echargeX && cd echargeX/apps/api
cat > .env.prod <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_ACCESS_SECRET=$(openssl rand -base64 48)
API_DOMAIN=api.example.com
PUBLIC_BASE_URL=https://api.example.com
API_BIND=127.0.0.1
TRUST_PROXY_HOPS=1
CORS_ORIGINS=https://app.example.com
EOF
chmod 600 .env.prod
docker compose --env-file .env.prod --profile prod up -d --build     # add --profile demo once for demo data (seed service, ALLOW_DEMO_SEED=true)
curl https://api.example.com/health/ready
```

Caddy obtains and renews Let's Encrypt certificates automatically. PostgreSQL is published on
`127.0.0.1` only. Back up the `pgdata` volume (`docker compose exec db pg_dump -U echargex echargex`).

## 5. CI: image to GHCR + Render redeploy

`.github/workflows/deploy-api.yml` (manual *Run workflow*): builds the image with BuildKit cache,
pushes `ghcr.io/<owner>/echargex-api:{sha-…, <branch>, latest}`, then — if the
`RENDER_DEPLOY_HOOK_URL` secret exists — POSTs the Render deploy hook (Render rebuilds from the
pinned branch) and, when the `ECX_API_PUBLIC_URL` variable is set, waits for `/health/ready`.
The GHCR image can be used directly by Fly (`fly deploy --image …`), Railway, ECS, Cloud Run, etc.

## 6. Pointing the app at the live API

```bash
# local APK build (see android-build.md)
EXPO_PUBLIC_API_MODE=http EXPO_PUBLIC_API_BASE_URL=https://<host>/v1 scripts/build-android-apk.sh

# EAS cloud build — profile `live` in apps/mobile/eas.json (edit its EXPO_PUBLIC_API_BASE_URL first)
cd apps/mobile && npx eas-cli build --platform android --profile live
```

Sign in with the demo accounts (`driver@` / `vendor@` / `admin@echargex.demo`, `Demo@1234`) when
the bootstrap seeded the database (`BOOTSTRAP_SEED` not `false`, empty DB).

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Build: `Cannot find module '@echargex/shared'` | build context is not the repo root (`rootDir`/context set to `apps/api`) |
| Start: `Invalid environment configuration` | missing/short `JWT_ACCESS_SECRET` or bad `DATABASE_URL` — see logs |
| Bootstrap: `extension "postgis" is not available` | database without PostGIS packages — use Render/Neon/Supabase/`postgis/postgis` |
| `self-signed certificate` / `unable to verify` with `DATABASE_SSL=true` | provider CA not public (Supabase) → `NODE_EXTRA_CA_CERTS` / `DATABASE_SSL_REJECT_UNAUTHORIZED=false`, or use the internal URL with `DATABASE_SSL=false` |
| `/health/ready` 503 | DB unreachable; check region (Render internal URLs work only within one region) |
| App times out on first request | free instance waking up (Render/Fly scale-to-zero) |
