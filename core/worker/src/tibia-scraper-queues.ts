import type { TibiaDataDomainId } from '@tibia-true-face/shared'

export const tibiaDataQueueName = 'tibia_data' as const

export function tibiaDataTaskId(domain: TibiaDataDomainId): string {
  return `tibia_data_${domain}` as const
}

export const tibiaDataJobPriority = {
  DEFAULT: 4,
} as const

export const tibiaDataSharedJobOpts = { maxAttempts: 3 as const }
