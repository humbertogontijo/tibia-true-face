# Coolify / Docker: Bun fullstack (HTTP proxy via Tailscale sidecar).
#
# Build:
#   docker build --target fullstack -t ttf-fullstack .

ARG BUN_VERSION=1.3.11

# Workspace manifests are isolated so dependency layers remain cacheable.
FROM oven/bun:${BUN_VERSION} AS manifests
WORKDIR /app

COPY package.json bun.lock turbo.json tsconfig.json ./
COPY apps/fullstack/package.json apps/fullstack/
COPY apps/worker/package.json apps/worker/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY core/api/package.json core/api/
COPY core/web/package.json core/web/
COPY core/worker/package.json core/worker/
COPY packages/core-web-next/package.json packages/core-web-next/
COPY packages/db/package.json packages/db/
COPY packages/emq-enqueue/package.json packages/emq-enqueue/
COPY packages/shared/package.json packages/shared/
COPY packages/tibia-assets/package.json packages/tibia-assets/
COPY scrapers/tibia-data/package.json scrapers/tibia-data/
COPY packages/tibia-observer/package.json packages/tibia-observer/
COPY scrapers/tibia-official/package.json scrapers/tibia-official/
COPY scrapers/tibia-wiki/package.json scrapers/tibia-wiki/

# Full dependencies are needed only to build Next.
FROM manifests AS deps
RUN bun install --frozen-lockfile

# The runtime gets production dependencies without the build toolchain.
FROM manifests AS prod-deps
ENV NODE_ENV=production
RUN bun install --frozen-lockfile --production --filter fullstack

# Source is kept separate from dependency stages so runtime copies do not bring
# build-stage node_modules along with them.
FROM manifests AS source
COPY apps apps
COPY core core
COPY packages packages
COPY scrapers scrapers
COPY scripts scripts

FROM deps AS build
COPY --from=source /app /app

# Next build reads NEXT_PUBLIC_* at build time; auth/db placeholders only for the build command.
ARG NEXT_PUBLIC_API_URL=http://localhost:3000
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NODE_ENV=production

# core/web `build` script uses --env-file=../../.env; provide an empty file.
RUN touch /app/.env \
  && BETTER_AUTH_URL="$NEXT_PUBLIC_API_URL" \
     CORS_ORIGIN="$NEXT_PUBLIC_API_URL" \
     BETTER_AUTH_SECRET=build-time-placeholder-secret-32chars \
     DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build \
     bun run --cwd core/web build

# -----------------------------------------------------------------------------
FROM oven/bun:${BUN_VERSION} AS fullstack
WORKDIR /app

ENV NODE_ENV=production \
    TTF_NEXT_DEV=0 \
    PORT=3000

# Start with production workspace links/dependencies, merge source, then add
# only the generated Next build output.
COPY --from=prod-deps /app /app
COPY --from=source /app /app
COPY --from=build /app/core/web/.next /app/core/web/.next
COPY docker/fullstack/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["/entrypoint.sh"]
