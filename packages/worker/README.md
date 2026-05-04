# @tibia-true-face/worker

[elephantmq](https://www.npmjs.com/package/elephantmq) job names, queue names, scheduling helpers, and **runtime** (workers + job implementations).

## Layout (filesystem)

- **`src/emq/`** — shared config (`bazaarWorkerConfig`), `WorkerJobContext`, elephantmq connection helpers, enqueue wrapper, pool concurrency env reads, cron registration.
- **`src/tibia-official/`** — Tibia.com character trade worker and helpers; **`src/tibia-official/jobs/`** — `bazaar_poll` / `bazaar_past_poll` / `bazaar_parse` (uses `@tibia-true-face/tibia-official`).
- **`src/aggregation/`** — DB work: **`jobs/`** — `rarity_catalog_rebuild`, `point_stats_rebuild`.
- **`src/tibia-data/`** — Tibia Data API worker; **`src/tibia-data/jobs/`** — per-domain handlers (queue `tibia_data`).
- **`src/tibia-wiki/`** — wiki catalog worker; **`src/tibia-wiki/jobs/`** — per-domain handlers.
- **Root** — `bazaar-queue.ts`, `aggregation-queue.ts`, `tibia-official-enqueue.ts`, `tibia-scraper-queues.ts`; **`bootstrap.ts`** — starts all workers (`@tibia-true-face/worker/bootstrap`).

## Entry points (v1)

- **Only** — the API loads workers with `import { bootstrapWorkers } from '@tibia-true-face/worker/bootstrap'` (see `apps/api`). There is no separate worker process for the first release; do not run a second process that calls `bootstrapWorkers` or you will duplicate queue consumers.

## Queues

| Queue | Pool | Contents |
|-------|------|----------|
| `bazaar` | tibia-official | Character trade poll / past / parse |
| `aggregation` | aggregation | Rarity catalog rebuild, point stats rebuild, … |
| `tibia_data` | tibia-data | Domain jobs (`tibia_data_*`) |
| `tibia_wiki` | tibia-wiki | One job name per wiki scraper domain |

**Postgres:** one shared `pg.Pool` for every `Queue` / `Worker`; size `WORKER_PG_POOL_MAX` (default 100, see `src/emq/shared-pg-pool.ts`). **Schema:** `ELEPHANTMQ_SCHEMA` (default `public`). **Concurrency:** tibia-official is `1`; override `API_WORKER_AGGREGATION_CONCURRENCY`, `API_WORKER_TIBIA_DATA_CONCURRENCY`, `API_WORKER_TIBIA_WIKI_CONCURRENCY` in `src/emq/pool-concurrency.ts`.

## Task kinds

- **Scheduled** — `JobScheduler` + cron rows from `emq/scraper-cron-items.ts` (UTC patterns). Migrate bootstrap also enqueues immediate jobs with deduplication keys matching those schedulers.
- **Ad hoc** — API (`tibia-official-enqueue` / `enqueueBazaarAuctionIngest`) or domain handlers calling `addJob` (see `emq/enqueue-job.ts`).

## Operations

- **Schema** — `elephantmq/migrate` runs from `scripts/emq-bootstrap.ts`, chained after Drizzle in `bun run --cwd packages/db migrate`.
- **Local bootstrap only** — `bun run --cwd packages/worker emq-bootstrap`.
