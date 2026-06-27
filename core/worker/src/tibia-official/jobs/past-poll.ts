import type { Queue } from 'elephantmq'
import {
  CHARACTER_TRADE_SUBTOPIC_PAST,
  resolveAuctionListLastPageIndex,
} from '@tibia-true-face/tibia-official'
import { auctionWorkerState } from '@tibia-true-face/db/schema'
import { enqueueBazaarListPageJobs } from '@tibia-true-face/emq-enqueue'
import { bazaarListPageDelayMs } from '@tibia-true-face/shared'
import { eq } from 'drizzle-orm'
import type { WorkerJobContext } from '../../emq/context'
import { PAST_LIST_INGEST_STATE_KEY } from '../constants'
import { runBazaarPollServerSaveGate } from '../bazaar-poll-gate'

export async function runPastPollJob(
  ctx: WorkerJobContext,
  tibiaOfficialQueue: Queue,
): Promise<
  { listPagesEnqueued: number; lastPageIndex: number } | { listPagesEnqueued: 0; skip: string }
> {
  const [existing] = await ctx.db
    .select({ value: auctionWorkerState.value })
    .from(auctionWorkerState)
    .where(eq(auctionWorkerState.key, PAST_LIST_INGEST_STATE_KEY))
    .limit(1)
  if (existing?.value === '1') {
    return { listPagesEnqueued: 0, skip: 'past_list_already_ingested' }
  }

  const gate = runBazaarPollServerSaveGate(ctx)
  if (!gate.ok) {
    return { listPagesEnqueued: 0, skip: gate.skip }
  }

  const maxPages = ctx.config.bazaar.poll.maxListPages
  const { lastPageIndex } = await resolveAuctionListLastPageIndex({
    listSubtopic: CHARACTER_TRADE_SUBTOPIC_PAST,
    maxPages: maxPages > 0 ? maxPages : undefined,
  })

  const listPagesEnqueued = await enqueueBazaarListPageJobs(
    tibiaOfficialQueue,
    lastPageIndex,
    {
      characterTradeSubtopic: CHARACTER_TRADE_SUBTOPIC_PAST,
      pageDelayMs: bazaarListPageDelayMs(),
    },
  )

  console.log(
    `[bazaar] past poll planned list_pages=${String(listPagesEnqueued)} last_page=${String(lastPageIndex)}`,
  )

  return { listPagesEnqueued, lastPageIndex }
}
