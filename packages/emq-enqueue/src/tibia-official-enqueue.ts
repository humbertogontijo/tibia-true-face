import type { Job, JobsOptions, Queue } from 'elephantmq'
import {
  bazaarJobPriority,
  bazaarParseEnqueueOpts,
  bazaarParseJobId,
  bazaarSharedJobOpts,
  bazaarTaskIdentifiers,
  buildAuctionParsePayload,
  type BazaarParseJobPayload,
} from './bazaar-queue'

export type BazaarParseQueueJobSpec = {
  name: typeof bazaarTaskIdentifiers.PARSE
  data: BazaarParseJobPayload
  opts: JobsOptions
}

/** Shared shape for {@link Queue.add} / {@link Queue.addBulk} (`name`, `data`, `opts`). */
export function buildBazaarParseQueueJobSpec(
  payload: BazaarParseJobPayload,
  priority: number,
): BazaarParseQueueJobSpec {
  return {
    name: bazaarTaskIdentifiers.PARSE,
    data: payload,
    opts: {
      jobId: bazaarParseJobId(payload),
      priority,
      attempts: bazaarSharedJobOpts.maxAttempts,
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
  const prio = bazaarJobPriority.PARSE
  for (let i = 0; i < payloads.length; i += bulkChunkSize) {
    const chunk = payloads.slice(i, i + bulkChunkSize)
    const jobs = chunk.map((payload) =>
      buildBazaarParseQueueJobSpec(payload, prio),
    )
    await q.addBulk(jobs)
  }
}

export type EnqueueBazaarAuctionIngestOptions = {
  /** When true, enqueues at `bazaarJobPriority.PARSE_HIGH` so it runs ahead of scheduled parse jobs. */
  highPriority?: boolean
}

/**
 * Enqueues parse (fetch + ingest) for one auction (same worker path as chunked poll enqueue).
 *
 * Caller must supply a {@link Queue} for the `bazaar` elephantmq queue (e.g. API singleton or worker queue).
 */
export async function enqueueBazaarAuctionIngest(
  q: Queue,
  auctionId: number,
  options: EnqueueBazaarAuctionIngestOptions = {},
): Promise<{ jobId: string }> {
  const priority = options.highPriority
    ? bazaarJobPriority.PARSE_HIGH
    : bazaarJobPriority.PARSE
  const job = await addBazaarParseJobToQueue(
    q,
    buildAuctionParsePayload(auctionId),
    priority,
  )
  return { jobId: String(job.id) }
}
