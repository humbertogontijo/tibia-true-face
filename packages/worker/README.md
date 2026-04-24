# @tibiagram/worker

Graphile Worker task identifiers, queue names, and scheduling helpers for the API process.

## Pools: bazaar, tibia-data, tibia-wiki

- **Bazaar** (`bazaar` queue) — `bazaar_queue.ts`, `bazaar-enqueue.ts`: Tibia.com character trade poll/past/parse.
- **Tibia Data** (`tibia_data` queue) — `tibia-scraper-queues.ts`: one `task_identifier` per **package domain** (e.g. `tibia_data_world`, `tibia_data_killstatistics`). The `@tibiagram/tibia-data` package owns **fetch + parse + types**; jobs orchestrate and write to `packages/db` (see `run-tibia-data-domain.ts`).
- **Tibia Wiki** (`tibia_wiki` queue) — same file: one task per wiki domain (`tibia_wiki_achievement`, …) plus the **synthetic** `rarity_catalog_rebuild` job (not a scraper package domain; DB rarity rebuild).
- Rarity’s queue is **`tibia_wiki`** (same as wiki domain jobs). Override concurrency with `API_GRAPHILE_TIBIA_WIKI_CONCURRENCY` (see `apps/api` `pool-concurrency.ts`).

## Task kinds

- **Scheduled** — after each run, jobs enqueue the next with `addJob(…, { runAt, jobKey, jobKeyMode: 'replace' })` using a **cron** schedule from `@tibiagram/shared` + `@tibiagram/tibia-data` / `tibia-wiki` `*DomainSchedules` (or `nextBossChancesFetchUtcMs` for `killstatistics`).
- **One-time** — stable `jobKey` in `graphile-bootstrap` or a manual enqueue for backfills.

## Adding a task

1. If it is a **scraper package domain**: add the domain and schedule in the scraper package, add a `tibia_*` task name via `tibiaDataTaskId` / `tibiaWikiTaskId`, register the handler in `tibia-data-pool.ts` or `tibia-wiki-pool.ts`, implement under `job-handlers/tibia-data/` or `tibia-wiki/`.
2. If it is **synthetic** (e.g. a DB-only job): add a stable identifier in this package, register in the appropriate pool, implement the handler in `job-handlers/`.
3. Map persistence into `packages/db` (one table per domain where applicable; see `schema.ts` and Drizzle migrations).

## Tibia data / wiki packages

Scraper packages should own **fetch / parse / types**; the API workers own **orchestration and persistence**. Generated JSON under `scrapers/*/generated` may still exist for the web app until reads move fully to DB-backed routes.
