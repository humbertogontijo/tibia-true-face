import type { Queue } from 'elephantmq'
import { CHARACTER_TRADE_SUBTOPIC_CURRENT } from '@tibia-true-face/tibia-official'
import { enqueueBazaarParseJobsInChunks } from '@tibia-true-face/emq-enqueue'
import type { WorkerJobContext } from '../../emq/context'
import { payloadsForAuctionIds } from '../enqueue-parse-jobs'
import { assertPollGuardsOk } from '../poll-guards'
import { collectNewAuctionIdsFromList } from '../collect-new-auction-ids'

export async function runPollJob(
  ctx: WorkerJobContext,
  tibiaOfficialQueue: Queue,
): Promise<{ enqueued: number } | { enqueued: 0; skip: string }> {
  const guards = await assertPollGuardsOk(ctx)
  if (!guards.ok) {
    return { enqueued: 0, skip: guards.skip }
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
