import type { TibiaDataDomainId, TibiaWikiDomainId } from '@tibiagram/shared'

export const tibiaDataQueueName = 'tibia_data' as const
export const tibiaWikiQueueName = 'tibia_wiki' as const

export function tibiaDataTaskId(domain: TibiaDataDomainId): string {
  return `tibia_data_${domain}` as const
}

export function tibiaWikiTaskId(domain: TibiaWikiDomainId): string {
  return `tibia_wiki_${domain}` as const
}

export const tibiaDataJobPriority = {
  DEFAULT: 4,
  /** Kill statistics / boss chances batch (was `boss_chances_rebuild`). */
  KILL_STATISTICS: 5,
} as const

export const tibiaWikiJobPriority = {
  /** Synthetic `rarity_catalog_rebuild` (see `rarityCatalogTaskIdentifiers` in `bazaar-queue.ts`). */
  RARITY_CATALOG: 3,
  DOMAIN: 4,
} as const

export const tibiaDataSharedJobOpts = { maxAttempts: 3 as const }
export const tibiaWikiSharedJobOpts = { maxAttempts: 3 as const }
