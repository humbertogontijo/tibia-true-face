# @tibiagram/worker

Graphile Worker task identifiers, queue names, and scheduling helpers for the API process.

## Generation vs bazaar

- **Bazaar** tasks (`bazaar_queue`) handle Tibia.com character trade poll/parse. See `bazaar-queue.ts`, `bazaar-enqueue.ts`.
- **Generation** tasks (`generation` queue) run jobs that **persist** data produced from **source packages** (`@tibiagram/tibia-data`, `@tibiagram/tibia-wiki`, …). Those packages own **fetch + parse + types**; worker jobs only **orchestrate and write** to Postgres, then the Hono API serves reads.

## Task kinds

- **Scheduled** — enqueue the next run with `addJob(…, { runAt, jobKey, jobKeyMode: 'replace' })` (see `apps/api` `schedule-*.ts`).
- **One-time** — a stable `jobKey` in `graphile-bootstrap` or a manual enqueue for backfills; no `runAt` chain when it should not repeat.

## Adding a task

1. Add `taskIdentifier` in this package (and queue name if a new one is required).
2. Register the handler in the appropriate Graphile pool in `apps/api/src/workers/` (`bazaar-pool.ts` for bazaar tasks, `generation-pool.ts` for rarity/boss, etc.) — see `apps/api/src/workers/README.md`.
3. Implement the job under `apps/api/src/job-handlers/` by importing upstream packages, then mapping results into `packages/db` tables.

## Other generated data (tibia-wiki, tibia-data, …)

Those packages should own **fetch / parse / types**; workers own **persistence**. Existing `generate` / `*.ts` artifacts under those packages may remain for **dev tooling** until each pipeline is moved to a one-time or scheduled job; the running app should read via the Hono API, not treat build output as the source of truth.
