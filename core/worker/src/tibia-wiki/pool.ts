import type { Pool } from 'pg'
import { TIBIA_WIKI_DOMAIN_IDS, type TibiaWikiDomainId } from '@tibia-true-face/shared'
import { Queue, Worker, type Job, type Processor } from 'elephantmq'
import { EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS } from '../emq/config'
import { emqConnectionOpts } from '../emq/emq'
import { buildTibiaWikiSchedulerTemplates } from '../emq/job-scheduler-templates'
import { registerJobSchedulers } from '../emq/register-job-schedulers'
import { logWorkerStart, withJobLogs } from '../emq/worker-log'
import { tibiaWikiWorkerConcurrency } from '../emq/worker-concurrency'
import { tibiaWikiQueueName, tibiaWikiTaskId } from '../tibia-scraper-queues'
import { runTibiaWikiDomainJob } from './jobs/run-tibia-wiki-domain'
import { superviseWorker } from '../worker-supervisor'

/**
 * TibiaWiki package domains: load/warm bundled wiki catalog (`generated/v1/*`) via {@link getPublicWikiCatalog}.
 */
export async function startTibiaWikiWorkerPool(args: {
  sharedPgPool: Pool
}): Promise<{ worker: Worker; promise: Promise<void> }> {
  const { sharedPgPool } = args
  const concurrency = tibiaWikiWorkerConcurrency()
  const taskNames = TIBIA_WIKI_DOMAIN_IDS.map(tibiaWikiTaskId).join('|')
  logWorkerStart({
    worker: 'tibia-wiki',
    queue: tibiaWikiQueueName,
    concurrency,
    tasks: taskNames,
    extra: { domain_count: TIBIA_WIKI_DOMAIN_IDS.length },
  })

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const q = new Queue(tibiaWikiQueueName, clientOpts)
  await q.waitUntilReady()
  await registerJobSchedulers(q, buildTibiaWikiSchedulerTemplates())

  const processor: Processor = async (job: Job) => {
    const name = job.name
    for (const domain of TIBIA_WIKI_DOMAIN_IDS) {
      const id = tibiaWikiTaskId(domain)
      if (name === id) {
        await withJobLogs('tibia-wiki', id, job, () =>
          runTibiaWikiDomainJob({
            domain: domain as TibiaWikiDomainId,
          }),
        )
        return
      }
    }
    throw new Error(`unknown job name on tibia_wiki queue: ${String(name)}`)
  }

  const w = new Worker(tibiaWikiQueueName, processor, {
    ...clientOpts,
    concurrency,
    lockDuration: EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS,
    maxStalledCount: 5,
  })
  await w.waitUntilReady()

  return { worker: w, promise: superviseWorker(w) }
}
