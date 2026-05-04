import type { TibiaDataDomainId, TibiaWikiDomainId } from '@tibia-true-face/shared'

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
  /** Wiki catalog domain jobs (`tibia_wiki_*`). */
  DOMAIN: 4,
} as const

export const tibiaDataSharedJobOpts = { maxAttempts: 3 as const }
export const tibiaWikiSharedJobOpts = { maxAttempts: 3 as const }
