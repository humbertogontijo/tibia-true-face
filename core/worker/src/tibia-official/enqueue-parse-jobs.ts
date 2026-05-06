import {
  bazaarJobPriority,
  bazaarQueueName,
  bazaarSharedJobOpts,
  bazaarTaskIdentifiers,
  buildAuctionParsePayload,
  type BazaarParseJobPayload,
} from '@tibia-true-face/emq-enqueue'
import type { WorkerJobContext } from '../emq/context'

export async function enqueueParseJobsInChunks(
  ctx: WorkerJobContext,
  payloads: BazaarParseJobPayload[],
): Promise<void> {
  const chunk = ctx.config.bazaar.flowProducer.bulkChunkSize
  for (let i = 0; i < payloads.length; i += chunk) {
    for (const payload of payloads.slice(i, i + chunk)) {
      await ctx.addJob(bazaarTaskIdentifiers.PARSE, payload, {
        queueName: bazaarQueueName,
        priority: bazaarJobPriority.PARSE,
        maxAttempts: bazaarSharedJobOpts.maxAttempts,
      })
    }
  }
}

export function payloadsForNewAuctionIds(
  newIds: number[],
  characterTradeSubtopic?: BazaarParseJobPayload['characterTradeSubtopic'],
): BazaarParseJobPayload[] {
  return newIds.map((id) =>
    buildAuctionParsePayload(id, { characterTradeSubtopic }),
  )
}
