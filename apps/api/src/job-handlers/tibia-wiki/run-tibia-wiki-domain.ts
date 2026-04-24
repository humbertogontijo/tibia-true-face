import type { TibiaWikiDomainId } from '@tibiagram/shared'
import { nextRunUtcMsFromDomainSchedule } from '@tibiagram/shared'
import { getPublicWikiCatalog } from '@tibiagram/tibia-wiki'
import { tibiaWikiDomainSchedules } from '@tibiagram/tibia-wiki'
import {
  tibiaWikiJobPriority,
  tibiaWikiQueueName,
  tibiaWikiSharedJobOpts,
  tibiaWikiTaskId,
} from '@tibiagram/worker'
import type { createDb } from '@tibiagram/db'
import type { AddJobFunction } from 'graphile-worker'

type Db = ReturnType<typeof createDb>

function sliceForDomain(
  c: ReturnType<typeof getPublicWikiCatalog>,
  domain: TibiaWikiDomainId,
): { kind: 'count'; n: number } {
  switch (domain) {
    case 'achievement':
      return { kind: 'count', n: c.achievements.length }
    case 'outfit':
      return { kind: 'count', n: c.outfits.length }
    case 'quest':
      return { kind: 'count', n: c.quests.length }
    case 'item':
      return { kind: 'count', n: c.items.length }
    case 'mount':
      return { kind: 'count', n: c.mounts.length }
    case 'bestiary':
      return { kind: 'count', n: c.bestiary.length }
    case 'bosstiary':
      return { kind: 'count', n: c.bosstiary.length }
  }
}

export async function runTibiaWikiDomainJob(args: {
  _db: Db
  domain: TibiaWikiDomainId
  addJob: AddJobFunction
}): Promise<void> {
  const { domain, addJob } = args
  const catalog = getPublicWikiCatalog()
  const s = sliceForDomain(catalog, domain)
  console.log(
    `[api-worker] tibia_wiki ${domain}: loaded catalog entries=${String(s.n)} (persist to wiki_* tables in a follow-up)`,
  )

  const runAt = new Date(
    nextRunUtcMsFromDomainSchedule(tibiaWikiDomainSchedules[domain]),
  )
  await addJob(
    tibiaWikiTaskId(domain),
    {},
    {
      queueName: tibiaWikiQueueName,
      runAt,
      jobKey: `tibia_wiki_${domain}_schedule`,
      jobKeyMode: 'replace' as const,
      priority: tibiaWikiJobPriority.DOMAIN,
      maxAttempts: tibiaWikiSharedJobOpts.maxAttempts,
    },
  )
}
