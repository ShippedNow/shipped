# syntax=docker/dockerfile:1
# One image, three entry points:
#   web      node apps/web/server.js      (Next.js standalone server)
#   worker   node worker/worker.mjs       (pg-boss jobs)
#   migrate  node db/dist/migrate.mjs     (Fly release command)

FROM node:26-slim AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo
# Node 25 and later ship without corepack. Install the pnpm that package.json pins.
COPY package.json ./
RUN npm install -g "$(node -p "require('./package.json').packageManager")"

# Fetch dependencies from the lockfile alone, so this layer survives source changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm fetch

COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm install --frozen-lockfile --offline
RUN pnpm build

FROM node:26-slim AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app

COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/worker/dist ./worker
COPY --from=build --chown=node:node /repo/packages/db/dist ./db/dist
COPY --from=build --chown=node:node /repo/packages/db/drizzle ./db/drizzle

USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
