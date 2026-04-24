function readIntEnv(name: string, defaultValue: number, min: number): number {
  const v = process.env[name]
  if (v == null || v === '') return defaultValue
  const n = Number(v)
  return Number.isFinite(n) && n >= min ? Math.floor(n) : defaultValue
}

/**
 * Tibia-facing bazaar tasks (`bazaar_poll`, `bazaar_past_poll`, `bazaar_parse`) share one
 * Graphile `run()` pool with **serial** execution by default (`1`) so we do not overlap
 * list/detail HTTP to Tibia.com. Override with `API_GRAPHILE_BAZAAR_CONCURRENCY` (not recommended).
 */
export function graphileBazaarPoolConcurrency(): number {
  return readIntEnv('API_GRAPHILE_BAZAAR_CONCURRENCY', 1, 1)
}

/**
 * Tibia Data API package domains. Default `2`.
 * Override: `API_GRAPHILE_TIBIA_DATA_CONCURRENCY`
 */
export function graphileTibiaDataPoolConcurrency(): number {
  return readIntEnv('API_GRAPHILE_TIBIA_DATA_CONCURRENCY', 2, 1)
}

/**
 * TibiaWiki package domains + rarity synthetic job. Default `2`.
 * Override: `API_GRAPHILE_TIBIA_WIKI_CONCURRENCY`
 */
export function graphileTibiaWikiPoolConcurrency(): number {
  return readIntEnv('API_GRAPHILE_TIBIA_WIKI_CONCURRENCY', 2, 1)
}

/**
 * @deprecated Use {@link graphileTibiaDataPoolConcurrency} and {@link graphileTibiaWikiPoolConcurrency}.
 * Kept for a transition if external tooling still sets `API_GRAPHILE_GENERATION_CONCURRENCY`.
 */
export function graphileGenerationPoolConcurrency(): number {
  return readIntEnv('API_GRAPHILE_GENERATION_CONCURRENCY', 2, 1)
}
