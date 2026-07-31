/**
 * Tibia Observer mini-world-change sync. elephantmq queue name **`observer`**.
 */
export const observerQueueName = 'observer' as const

export const observerTaskIdentifiers = {
  MWC_SYNC: 'observer_mwc_sync',
} as const

export const observerSharedJobOpts = {
  maxAttempts: 3 as const,
}

/** At most one MWC sync active; overlapping ticks stash one follow-up. */
export const observerMwcDeduplication = {
  id: 'observer_mwc_sync',
  keepLastIfActive: true,
} as const
