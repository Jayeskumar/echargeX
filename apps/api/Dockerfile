# syntax=docker/dockerfile:1.7
# eChargeX API — multi-stage production image.
# Build context is the REPOSITORY ROOT (the API consumes packages/shared):
#   docker build -f apps/api/Dockerfile -t echargex-api .
ARG NODE_IMAGE=node:22-bookworm-slim

# --- 1. shared domain package -------------------------------------------------
FROM ${NODE_IMAGE} AS shared
WORKDIR /repo/packages/shared
COPY packages/shared/package.json packages/shared/tsconfig.json packages/shared/tsconfig.build.json ./
RUN npm install --no-audit --no-fund --ignore-scripts
COPY packages/shared/src ./src
# Tests are not shipped (they also need @types/node, which the monorepo root normally hoists).
RUN rm -rf src/__tests__ && npm run build && rm -rf node_modules

# --- 2. API build (dev deps) ---------------------------------------------------
FROM ${NODE_IMAGE} AS build
WORKDIR /repo/apps/api
COPY --from=shared /repo/packages/shared /repo/packages/shared
COPY apps/api/package.json apps/api/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY apps/api/tsconfig.json apps/api/tsconfig.build.json apps/api/nest-cli.json ./
COPY apps/api/src ./src
RUN npm run build && npm prune --omit=dev

# --- 3. runtime (non-root, prod deps only) -------------------------------------
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    NODE_OPTIONS=--enable-source-maps
WORKDIR /repo/apps/api
# node_modules/@echargex/shared is a symlink to ../../../../packages/shared — keep the same layout.
COPY --from=build --chown=node:node /repo/packages/shared/package.json /repo/packages/shared/package.json
COPY --from=build --chown=node:node /repo/packages/shared/dist /repo/packages/shared/dist
COPY --from=build --chown=node:node /repo/apps/api/package.json ./package.json
COPY --from=build --chown=node:node /repo/apps/api/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/api/dist ./dist
USER node
EXPOSE 3000
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
# Migrations: `node dist/cli/migrate.js` (run as a one-off job before rolling out a new version).
CMD ["node", "dist/main.js"]
