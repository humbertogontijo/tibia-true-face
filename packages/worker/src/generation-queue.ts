/** Jobs that materialize generated data (boss chances, catalog sync, etc.). */
export const generationQueueName = 'generation' as const

export const bossChancesTaskIdentifiers = {
  /** Rebuild per-world boss chance JSON (Tibia.com kill stats + appearance history + distribution math). */
  REBUILD: 'boss_chances_rebuild',
} as const

export const generationJobPriority = {
  /** Infrequent batch work; keep above bazaar noise if needed. */
  BOSS_CHANCES_REBUILD: 5,
} as const

export const generationSharedJobOpts = {
  maxAttempts: 3 as const,
}
