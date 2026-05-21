import type { Job, JobsOptions, Queue } from 'elephantmq'
import {
  bazaarParseEnqueueOpts,
  bazaarParseJobId,
  buildAuctionParsePayload,
  tibiaOfficialJobPriority,
  tibiaOfficialSharedJobOpts,
  tibiaOfficialTaskIdentifiers,
  type BazaarParseJobPayload,
} from './tibia-official-queue'

export type BazaarParseQueueJobSpec = {
  name: typeof tibiaOfficialTaskIdentifiers.bazaar.PARSE
  data: BazaarParseJobPayload
  opts: JobsOptions
}

/** Shared shape for {@link Queue.add} / {@link Queue.addBulk} (`name`, `data`, `opts`). */
export function buildBazaarParseQueueJobSpec(
  payload: BazaarParseJobPayload,
  priority: number,
): BazaarParseQueueJobSpec {
  return {
    name: tibiaOfficialTaskIdentifiers.bazaar.PARSE,
    data: payload,
    opts: {
      jobId: bazaarParseJobId(payload),
      priority,
      attempts: tibiaOfficialSharedJobOpts.maxAttempts,
      ...bazaarParseEnqueueOpts,
    },
  }
}

async function addBazaarParseJobToQueue(
  q: Queue,
  payload: BazaarParseJobPayload,
  priority: number,
): Promise<Job> {
  const spec = buildBazaarParseQueueJobSpec(payload, priority)
  return q.add(spec.name, spec.data, spec.opts)
}

export async function enqueueBazaarParseJobsInChunks(
  q: Queue,
  payloads: BazaarParseJobPayload[],
  bulkChunkSize: number,
): Promise<void> {
  const prio = tibiaOfficialJobPriority.bazaar.PARSE
  for (let i = 0; i < payloads.length; i += bulkChunkSize) {
    const chunk = payloads.slice(i, i + bulkChunkSize)
    const jobs = chunk.map((payload) =>
      buildBazaarParseQueueJobSpec(payload, prio),
    )
    await q.addBulk(jobs)
  }
}

export type EnqueueBazaarAuctionIngestOptions = {
  /** When true, enqueues at `tibiaOfficialJobPriority.bazaar.PARSE_HIGH` so it runs ahead of scheduled parse jobs. */
  highPriority?: boolean
}

/**
 * Enqueues parse (fetch + ingest) for one auction (same worker path as chunked poll enqueue).
 *
 * Caller must supply a {@link Queue} for the `tibia_official` elephantmq queue (e.g. API singleton or worker queue).
 */
export async function enqueueBazaarAuctionIngest(
  q: Queue,
  auctionId: number,
  options: EnqueueBazaarAuctionIngestOptions = {},
): Promise<{ jobId: string }> {
  const priority = options.highPriority
    ? tibiaOfficialJobPriority.bazaar.PARSE_HIGH
    : tibiaOfficialJobPriority.bazaar.PARSE
  const job = await addBazaarParseJobToQueue(
    q,
    buildAuctionParsePayload(auctionId),
    priority,
  )
  return { jobId: String(job.id) }
}
