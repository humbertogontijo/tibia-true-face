# Graphile workers (process pools)

The API process starts **two** separate [`graphile-worker`](https://github.com/graphile/worker) `run()` instances that share the same `DATABASE_URL` and `graphile_worker` job table. Each pool only **registers the task handlers it supports**, so jobs are claimed by a worker that knows how to execute them.

| Pool        | Task identifiers              | Default concurrency | Purpose |
|------------|------------------------------|--------------------|---------|
| **Bazaar** | `bazaar_poll`, `bazaar_past_poll`, `bazaar_parse` | `1` (`API_GRAPHILE_BAZAAR_CONCURRENCY`) | Serial Tibia.com bazaar list/detail work — no overlapping jobs unless you override env. |
| **Generation** | `rarity_catalog_rebuild`, `boss_chances_rebuild` | `2` (`API_GRAPHILE_GENERATION_CONCURRENCY`) | Rarity + boss snapshots; can run in parallel with each other and **while bazaar is idle or busy** on a second slot. |

Job **implementations** live under `job-handlers/` (grouped as `bazaar/` vs `generation/`). Shared config, context types, and lock/heartbeat utilities live under `graphile/`. Tibia bazaar **helpers** (enqueue parse jobs, list guards, etc.) are under `bazaar/`.
