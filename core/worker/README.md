# @tibia-true-face/worker

ElephantMQ **workers** (consumers) and EMQ-related helpers for Tibia.com bazaar, aggregation, and Tibia Data domains.

## Layout

- **Bootstrap** — `@tibia-true-face/worker/bootstrap` exports `bootstrapWorkers(databaseUrl)` — starts every worker pool against a shared `pg.Pool` (queues use `skipMigrations: true`; run `bun run --cwd packages/db migrate` to apply base + elephantmq migrations first).

- **Root** — `aggregation-queue.ts`, `kill-statistics-queue.ts`, `observer-queue.ts`, `tibia-scraper-queues.ts`; bazaar producer helpers live in `@tibia-true-face/emq-enqueue` (`tibia_official` + `enqueueBazaarAuctionIngest` for the HTTP API).

- **`emq/`** — shared connection options, repeatable `JobScheduler` templates (elephantmq `RepeatOptions`: `every` / `pattern`), enqueue helpers, per-queue `Worker` concurrency.

- **`tibia-official/`** — Tibia.com HTML scraping on the `tibia_official` queue (`bazaar_poll` → `bazaar_list_page` → `bazaar_parse`).

- **`kill-statistics/`** — tibiamaps → boss chances (`kill_statistics` queue). History + gap fill run in **`boss-chances-migrate`** (part of `db:migrate`); the worker only pulls **latest**.

- **`observer/`** — Tibia Observer MWC sync on the `observer` queue.

- **`aggregation/`** — rarity catalog + point stats maintenance workers.

- **`tibia-data/`** — TibiaData client jobs (domains + dump sync).

TibiaWiki catalog data lives in `scrapers/tibia-wiki/generated/v1`. Refresh from TibiaWiki API with **`bun run build:wiki-catalog`** from repo root.

## One process, one bootstrap

**Exactly one** running process should call `bootstrapWorkers` per environment. Use **`bun run dev`** or **`bun run start`** (fullstack) from repo root — do not run `apps/worker` alongside fullstack.

- **`dev`** / **`start`** — fullstack with EMQ `bazaar_poll` → `bazaar_parse` on `tibia_official` (unless `BAZAAR_SKIP_SCRAPE=1`).

- **`emq-bootstrap`** — `bun run --cwd core/worker emq-bootstrap` — optional one-off seed path (also invoked after `packages/db` migrate when appropriate).
- **`boss-chances-migrate`** — `bun run --cwd core/worker boss-chances-migrate` — sync tibiamaps archive + current repos into `boss_appearance_state` / `boss_chances` (idempotent watermarks; runs automatically after Drizzle in `db:migrate`).

- **Ad hoc** — API enqueue via `@tibia-true-face/emq-enqueue` / `enqueueBazaarAuctionIngest`, or domain handlers calling `addJob` (see `emq/enqueue-job.ts`).
