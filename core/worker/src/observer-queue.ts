/**
 * Tibia Observer mini-world-change sync. elephantmq queue name **`observer`**.
 */
export const observerQueueName = 'observer' as const

export const observerTaskIdentifiers = {
  MWC_SYNC: 'observer_mwc_sync',
} as const

/** ~3h SS window / 30s backoff + buffer. */
export const OBSERVER_MWC_SS_MAX_ATTEMPTS = 400 as const
export const OBSERVER_MWC_SS_BACKOFF_MS = 30_000 as const

export const observerSharedJobOpts = {
  maxAttempts: OBSERVER_MWC_SS_MAX_ATTEMPTS,
  backoff: {
    type: 'fixed' as const,
    delay: OBSERVER_MWC_SS_BACKOFF_MS,
  },
}
