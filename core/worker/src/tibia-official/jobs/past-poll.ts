import type { Queue } from 'elephantmq'
import { CHARACTER_TRADE_SUBTOPIC_PAST } from '@tibia-true-face/tibia-official'
import { auctionWorkerState } from '@tibia-true-face/db/schema'
import { enqueueBazaarParseJobsInChunks } from '@tibia-true-face/emq-enqueue'
import { eq } from 'drizzle-orm'
import type { WorkerJobContext } from '../../emq/context'
import { PAST_LIST_INGEST_STATE_KEY } from '../constants'
import { payloadsForAuctionIds } from '../enqueue-parse-jobs'
import { runBazaarPollPreflight } from '../bazaar-poll-preflight'
import { collectNewAuctionIdsFromList } from '../collect-new-auction-ids'

export async function runPastPollJob(
  ctx: WorkerJobContext,
  tibiaOfficialQueue: Queue,
): Promise<{ enqueued: number } | { enqueued: 0; skip: string }> {
  if (ctx.config.bazaar.poll.skipPastBackfill) {
    return { enqueued: 0, skip: 'past_backfill_disabled' }
  }

  const [existing] = await ctx.db
    .select({ value: auctionWorkerState.value })
    .from(auctionWorkerState)
    .where(eq(auctionWorkerState.key, PAST_LIST_INGEST_STATE_KEY))
    .limit(1)
  if (existing?.value === '1') {
    return { enqueued: 0, skip: 'past_list_already_ingested' }
  }

  const preflight = await runBazaarPollPreflight(ctx)
  if (!preflight.ok) {
    return { enqueued: 0, skip: preflight.skip }
  }

  const enqueued = await collectNewAuctionIdsFromList(ctx, {
    listSubtopic: CHARACTER_TRADE_SUBTOPIC_PAST,
    onPageAuctionIds: async ({ auctionIds }) => {
      const payloads = payloadsForAuctionIds(auctionIds, CHARACTER_TRADE_SUBTOPIC_PAST)
      await enqueueBazaarParseJobsInChunks(
        tibiaOfficialQueue,
        payloads,
        ctx.config.bazaar.flowProducer.bulkChunkSize,
      )
    },
  })

  await ctx.db
    .insert(auctionWorkerState)
    .values({ key: PAST_LIST_INGEST_STATE_KEY, value: '1' })
    .onConflictDoUpdate({
      target: auctionWorkerState.key,
      set: { value: '1' },
    })

  return { enqueued }
}
