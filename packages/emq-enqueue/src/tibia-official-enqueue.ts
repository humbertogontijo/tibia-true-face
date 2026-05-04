import { Pool } from 'pg'
import { Queue } from 'elephantmq'
import {
  bazaarJobPriority,
  bazaarQueueName,
  bazaarSharedJobOpts,
  bazaarTaskIdentifiers,
  buildAuctionParsePayload,
} from './bazaar-queue'
import { emqConnectionOpts } from './emq-connection'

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
  const pool = new Pool({ connectionString, max: 2 })
  try {
    const q = new Queue(bazaarQueueName, emqConnectionOpts(pool))
    await q.waitUntilReady()
    const job = await q.add(
      bazaarTaskIdentifiers.PARSE,
      buildAuctionParsePayload(auctionId),
      {
        priority,
        attempts: bazaarSharedJobOpts.maxAttempts,
      },
    )
    return { jobId: String(job.id) }
  } finally {
    await pool.end()
  }
}
