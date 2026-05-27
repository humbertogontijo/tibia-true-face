import type { Queue } from 'elephantmq'
import { CHARACTER_TRADE_SUBTOPIC_CURRENT } from '@tibia-true-face/tibia-official'
import { enqueueBazaarParseJobsInChunks } from '@tibia-true-face/emq-enqueue'
import type { WorkerJobContext } from '../../emq/context'
import { runBazaarPollPreflight } from '../bazaar-poll-preflight'
import { payloadsForAuctionIds } from '../enqueue-parse-jobs'
import { collectNewAuctionIdsFromList } from '../collect-new-auction-ids'

export async function runPollJob(
  ctx: WorkerJobContext,
  tibiaOfficialQueue: Queue,
): Promise<{ enqueued: number } | { enqueued: 0; skip: string }> {
  const preflight = await runBazaarPollPreflight(ctx)
  if (!preflight.ok) {
    return { enqueued: 0, skip: preflight.skip }
  }

  const enqueued = await collectNewAuctionIdsFromList(ctx, {
    listSubtopic: CHARACTER_TRADE_SUBTOPIC_CURRENT,
    onPageAuctionIds: async ({ auctionIds }) => {
      const payloads = payloadsForAuctionIds(auctionIds)
      await enqueueBazaarParseJobsInChunks(
        tibiaOfficialQueue,
        payloads,
        ctx.config.bazaar.flowProducer.bulkChunkSize,
      )
    },
  })

  return { enqueued }
}
