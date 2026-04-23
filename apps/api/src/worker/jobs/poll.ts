import { CHARACTER_TRADE_SUBTOPIC_CURRENT } from '@tibiagram/bazaar-ingest'
import type { BazaarWorkerCtx } from '../context'
import { enqueueParseJobsInChunks, payloadsForNewAuctionIds } from '../enqueue-parse-jobs'
import { assertPollGuardsOk } from '../poll-guards'
import { collectNewAuctionIdsFromList } from '../collect-new-auction-ids'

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
