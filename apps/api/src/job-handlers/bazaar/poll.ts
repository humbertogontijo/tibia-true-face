import { CHARACTER_TRADE_SUBTOPIC_CURRENT } from '@tibiagram/tibia-official'
import type { BazaarWorkerCtx } from '../../graphile/context'
import { enqueueParseJobsInChunks, payloadsForNewAuctionIds } from '../../bazaar/enqueue-parse-jobs'
import { assertPollGuardsOk } from '../../bazaar/poll-guards'
import { collectNewAuctionIdsFromList } from '../../bazaar/collect-new-auction-ids'

export async function runPollJob(
  ctx: BazaarWorkerCtx,
): Promise<{ enqueued: number } | { enqueued: 0; skip: string }> {
  const guards = await assertPollGuardsOk(ctx, 'bazaar-poll')
  if (!guards.ok) {
    return { enqueued: 0, skip: guards.skip }
  }

  const enqueued = await collectNewAuctionIdsFromList(ctx, {
    listSubtopic: CHARACTER_TRADE_SUBTOPIC_CURRENT,
    logPrefix: 'bazaar-poll',
    onPageNewIds: async ({ newIds }) => {
      const payloads = payloadsForNewAuctionIds(newIds)
      await enqueueParseJobsInChunks(ctx, payloads, 'bazaar-poll')
    },
  })

  return { enqueued }
}
