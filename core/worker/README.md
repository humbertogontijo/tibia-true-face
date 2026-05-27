# @tibia-true-face/worker

ElephantMQ **workers** (consumers) and EMQ-related helpers for Tibia.com bazaar, aggregation, Tibia Data, and Tibia Wiki domains.

## Layout

- **Bootstrap** — `@tibia-true-face/worker/bootstrap` exports `bootstrapWorkers(databaseUrl)` — starts every worker pool against a shared `pg.Pool` (queues use `skipMigrations: true`; run `bun run --cwd packages/db migrate` to apply base + elephantmq migrations first).

- **Root** — `aggregation-queue.ts`, `tibia-scraper-queues.ts`; producer helpers live in `@tibia-true-face/emq-enqueue` (shared `tibia_official` queue + `enqueueBazaarAuctionIngest` for the HTTP API).

- **`emq/`** — shared connection options, repeatable `JobScheduler` templates (elephantmq `RepeatOptions`: `every` / `pattern`), enqueue helpers, per-queue `Worker` concurrency.

- **`tibia-official/`** — Tibia.com HTML scraping (character trade poll/parse, kill statistics) on the `tibia_official` queue with concurrency 1. Bazaar poll mirrors exevo-pan: server-save blockout + worlds guard, 5m repeat, list delays (500/1000 ms) and detail delays (500/1500 ms) during UTC server-save hour, parse only for auctions not yet in DB.

- **`aggregation/`** — rarity catalog + point stats maintenance workers.

- **`tibia-data/`** — TibiaData client jobs (domains + dump sync).

- **`tibia-wiki/`** — TibiaWiki JSON + sprite jobs.

## One process, one bootstrap

**Exactly one** running process should call `bootstrapWorkers` for a given environment: either **`apps/fullstack`** (Next + in-process API + workers) or **`apps/worker`** (workers only), or a custom entry you own. Never run **`fullstack` and `apps/worker` together** or you will duplicate queue consumers.

The HTTP API in **`core/api`** does **not** load workers.

## Scripts

- **`core/worker` dev** — `bun run dev:worker` from repo root (runs **`apps/worker`** on Node with `tsx`; required for `TIBIA_FETCH_PROXY` SOCKS — Bun lacks SOCKS support).

- **`emq-bootstrap`** — `bun run --cwd core/worker emq-bootstrap` — optional one-off seed path (also invoked after `packages/db` migrate when appropriate).

- **Ad hoc** — API enqueue via `@tibia-true-face/emq-enqueue` / `enqueueBazaarAuctionIngest`, or domain handlers calling `addJob` (see `emq/enqueue-job.ts`).
