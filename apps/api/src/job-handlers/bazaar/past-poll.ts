import { CHARACTER_TRADE_SUBTOPIC_PAST } from '@tibiagram/tibia-official'
import { auctionWorkerState } from '@tibiagram/db/schema'
import { eq } from 'drizzle-orm'
import type { BazaarWorkerCtx } from '../../graphile/context'
import { PAST_LIST_INGEST_STATE_KEY } from '../../bazaar/constants'
import { enqueueParseJobsInChunks, payloadsForNewAuctionIds } from '../../bazaar/enqueue-parse-jobs'
import { assertPollGuardsOk } from '../../bazaar/poll-guards'
import { collectNewAuctionIdsFromList } from '../../bazaar/collect-new-auction-ids'

export async function runPastPollJob(
  ctx: BazaarWorkerCtx,
): Promise<{ enqueued: number } | { enqueued: 0; skip: string }> {
  if (ctx.config.poll.skipPastBackfill) {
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

  const guards = await assertPollGuardsOk(ctx, 'bazaar-past-poll')
  if (!guards.ok) {
    return { enqueued: 0, skip: guards.skip }
  }

  const enqueued = await collectNewAuctionIdsFromList(ctx, {
    listSubtopic: CHARACTER_TRADE_SUBTOPIC_PAST,
    logPrefix: 'bazaar-past-poll',
    onPageNewIds: async ({ newIds }) => {
      const payloads = payloadsForNewAuctionIds(newIds, CHARACTER_TRADE_SUBTOPIC_PAST)
      await enqueueParseJobsInChunks(ctx, payloads, 'bazaar-past-poll')
    },
  })

  await ctx.db
    .insert(auctionWorkerState)
    .values({ key: PAST_LIST_INGEST_STATE_KEY, value: '1' })
    .onConflictDoUpdate({
      target: auctionWorkerState.key,
      set: { value: '1' },
    })

  if (enqueued === 0) {
    console.log(
      '[bazaar-past-poll] no new auction ids; marked past list ingest complete',
    )
    return { enqueued: 0 }
  }

  return { enqueued }
}
