# Graphile workers (process pools)

The API process starts **three** separate [`graphile-worker`](https://github.com/graphile/worker) `run()` instances that share the same `DATABASE_URL` and `graphile_worker` job table. Each pool only **registers the task handlers it supports**, so jobs are claimed by a worker that knows how to execute them.

| Pool | Task identifiers | Default concurrency | Purpose |
|------|-----------------|------------------------|---------|
| **Bazaar** | `bazaar_poll`, `bazaar_past_poll`, `bazaar_parse` | `1` (`API_GRAPHILE_BAZAAR_CONCURRENCY`) | Serial Tibia.com bazaar list/detail work. |
| **Tibia Data** | `tibia_data_*` (one per domain: `world`, `killstatistics`, …) | `2` (`API_GRAPHILE_TIBIA_DATA_CONCURRENCY`) | Tibia Data API–backed domains; `killstatistics` runs the former boss / kill-statistics pipeline. |
| **Tibia Wiki** | `tibia_wiki_*` (seven domains) + `rarity_catalog_rebuild` (synthetic) | `2` (`API_GRAPHILE_TIBIA_WIKI_CONCURRENCY`) | Wiki domain jobs + rarity catalog materialization. |

Job **implementations** live under `job-handlers/bazaar/`, `job-handlers/tibia-data/`, and `job-handlers/tibia-wiki/`. Shared config (`bazaarWorkerConfig`), context types, and lock/heartbeat utilities live under `graphile/`. Tibia bazaar **helpers** are under `bazaar/`.

Entry point: `start-graphile.ts` → `startBazaarGraphilePool`, `startTibiaDataGraphilePool`, `startTibiaWikiGraphilePool`.
