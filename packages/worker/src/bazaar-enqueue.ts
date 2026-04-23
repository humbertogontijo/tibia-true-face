import { quickAddJob } from 'graphile-worker'
import {
  bazaarJobPriority,
  bazaarQueueName,
  bazaarSharedJobOpts,
  bazaarTaskIdentifiers,
  buildAuctionParsePayload,
} from './bazaar-queue'

export type EnqueueBazaarAuctionIngestOptions = {
  /** When true, enqueues at `bazaarJobPriority.PARSE_HIGH` so it runs ahead of scheduled parse jobs. */
  highPriority?: boolean
  connectionString?: string
}

/**
 * Enqueues parse (fetch + ingest) for one auction (same as bazaar poll bulk enqueue).
 *
 * Defaults to `process.env.DATABASE_URL` and normal parse priority.
 */
export async function enqueueBazaarAuctionIngest(
  auctionId: number,
  options: EnqueueBazaarAuctionIngestOptions = {},
): Promise<{ jobId: string }> {
  const connectionString = options.connectionString ?? process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured')
  }
  const priority = options.highPriority
    ? bazaarJobPriority.PARSE_HIGH
    : bazaarJobPriority.PARSE
  const job = await quickAddJob(
    { connectionString },
    bazaarTaskIdentifiers.PARSE,
    buildAuctionParsePayload(auctionId),
    {
      queueName: bazaarQueueName,
      priority,
      maxAttempts: bazaarSharedJobOpts.maxAttempts,
    },
  )
  return { jobId: String(job.id) }
}
