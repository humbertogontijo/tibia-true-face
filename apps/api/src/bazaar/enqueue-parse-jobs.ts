import {
  bazaarJobPriority,
  bazaarQueueName,
  bazaarSharedJobOpts,
  bazaarTaskIdentifiers,
  buildAuctionParsePayload,
  type BazaarParseJobPayload,
} from '@tibiagram/worker'
import type { BazaarWorkerCtx } from '../graphile/context'

export async function enqueueParseJobsInChunks(
  ctx: BazaarWorkerCtx,
  payloads: BazaarParseJobPayload[],
  logPrefix: string,
): Promise<void> {
  const chunk = ctx.config.worker.flowBulkChunkSize
  for (let i = 0; i < payloads.length; i += chunk) {
    for (const payload of payloads.slice(i, i + chunk)) {
      await ctx.addJob(bazaarTaskIdentifiers.PARSE, payload, {
        queueName: bazaarQueueName,
        priority: bazaarJobPriority.PARSE,
        maxAttempts: bazaarSharedJobOpts.maxAttempts,
      })
    }
  }
  const batches = Math.ceil(payloads.length / chunk)
  console.log(
    `[${logPrefix}] enqueued ${payloads.length} auction ingest job(s) in ${batches} bulk batch(es)`,
  )
}

export function payloadsForNewAuctionIds(
  newIds: number[],
  characterTradeSubtopic?: BazaarParseJobPayload['characterTradeSubtopic'],
): BazaarParseJobPayload[] {
  return newIds.map((id) =>
    buildAuctionParsePayload(id, { characterTradeSubtopic }),
  )
}
