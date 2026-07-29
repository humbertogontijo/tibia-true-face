# Coolify / Docker: Bun fullstack + Node worker (SOCKS via Tailscale sidecar).
# Targets: `fullstack` (default) | `worker`
#
# Build:
#   docker build --target fullstack -t ttf-fullstack .
#   docker build --target worker -t ttf-worker .

ARG BUN_VERSION=1.3.11
ARG NODE_VERSION=22

# -----------------------------------------------------------------------------
FROM oven/bun:${BUN_VERSION} AS deps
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
COPY scrapers/tibia-observer/package.json scrapers/tibia-observer/
COPY scrapers/tibia-official/package.json scrapers/tibia-official/
COPY scrapers/tibia-wiki/package.json scrapers/tibia-wiki/

RUN bun install --frozen-lockfile

# -----------------------------------------------------------------------------
FROM deps AS build
WORKDIR /app

COPY apps apps
COPY core core
COPY packages packages
COPY scrapers scrapers
COPY scripts scripts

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

COPY --from=build /app /app
COPY docker/fullstack/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["/entrypoint.sh"]

# -----------------------------------------------------------------------------
# Node worker: tibia.com scraping via TIBIA_FETCH_PROXY (SOCKS). Bun cannot use SOCKS.
FROM node:${NODE_VERSION}-bookworm-slim AS worker
WORKDIR /app

ENV NODE_ENV=production

COPY --from=build /app /app

WORKDIR /app/apps/worker
CMD ["node", "--import", "tsx", "src/index.ts"]
