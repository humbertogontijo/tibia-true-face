/**
 * Tibia Observer mini-world-change + raid + boosts sync. elephantmq queue name **`observer`**.
 */
export const observerQueueName = 'observer' as const

export const observerTaskIdentifiers = {
  /** SS cron: discover pending worlds and enqueue per-world poll jobs. */
  MWC_PLAN: 'observer_mwc_plan',
  /** One world per job; self-requeues until boot or SS window ends. */
  MWC_WORLD: 'observer_mwc_world',
  /**
   * Periodic: assign raid worlds (full unlock), ensure raid rules, poll /Raids,
   * and refresh daily boosted creature/boss.
   */
  RAIDS_PLAN: 'observer_raids_plan',
} as const

/** ~2h @ 5s + ~1h @ 15s + buffer for per-world poll jobs. */
export const OBSERVER_MWC_WORLD_MAX_ATTEMPTS = 1800 as const

/** Default poll interval while SS → SS+2h (adaptive “aggressive” phase). */
export const OBSERVER_MWC_BACKOFF_AGGRESSIVE_MS_DEFAULT = 5_000 as const

/** Default poll interval while SS+2h → hard end (“ceiling” phase). */
export const OBSERVER_MWC_BACKOFF_CEILING_MS_DEFAULT = 15_000 as const

/** Fallback fixed backoff for EMQ fetch-error retries (aggressive default). */
export const observerWorldJobOpts = {
  maxAttempts: OBSERVER_MWC_WORLD_MAX_ATTEMPTS,
  backoff: {
    type: 'fixed' as const,
    delay: OBSERVER_MWC_BACKOFF_AGGRESSIVE_MS_DEFAULT,
  },
}

/** Planner rarely fails; few attempts is enough. */
export const observerPlanJobOpts = {
  maxAttempts: 5,
  backoff: {
    type: 'fixed' as const,
    delay: OBSERVER_MWC_BACKOFF_AGGRESSIVE_MS_DEFAULT,
  },
}

/** Stable EMQ job id for one world in one SS calendar day (UTC date of ssMs). */
export function observerMwcWorldJobId(worldName: string, ssMs: number): string {
  const day = new Date(ssMs).toISOString().slice(0, 10)
  const world = worldName.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_')
  return `mwc_world:${world}:${day}`
}

export type ObserverMwcWorldJobPayload = {
  worldName: string
  ssMs: number
}
