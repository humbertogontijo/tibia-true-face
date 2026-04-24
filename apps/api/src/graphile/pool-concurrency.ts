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
 * Rarity catalog rebuild + boss chances rebuild run in a **separate** Graphile pool so they
 * can execute in parallel with each other and **with** bazaar work. Default `2`.
 */
export function graphileGenerationPoolConcurrency(): number {
  return readIntEnv('API_GRAPHILE_GENERATION_CONCURRENCY', 2, 1)
}
