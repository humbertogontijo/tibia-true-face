import { CHARACTER_TRADE_SUBTOPIC_CURRENT } from '@tibia-true-face/tibia-official'
import type { WorkerJobContext } from '../../emq/context'
import { enqueueParseJobsInChunks, payloadsForNewAuctionIds } from '../enqueue-parse-jobs'
import { assertPollGuardsOk } from '../poll-guards'
import { collectNewAuctionIdsFromList } from '../collect-new-auction-ids'

export async function runPollJob(
  ctx: WorkerJobContext,
): Promise<{ enqueued: number } | { enqueued: 0; skip: string }> {
  const guards = await assertPollGuardsOk(ctx)
  if (!guards.ok) {
    return { enqueued: 0, skip: guards.skip }
  }

  const enqueued = await collectNewAuctionIdsFromList(ctx, {
    listSubtopic: CHARACTER_TRADE_SUBTOPIC_CURRENT,
    onPageNewIds: async ({ newIds }) => {
      const payloads = payloadsForNewAuctionIds(newIds)
      await enqueueParseJobsInChunks(ctx, payloads)
    },
  })

  return { enqueued }
}
