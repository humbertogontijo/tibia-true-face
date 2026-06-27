import type { Queue } from 'elephantmq'
import {
  CHARACTER_TRADE_SUBTOPIC_CURRENT,
  resolveAuctionListLastPageIndex,
} from '@tibia-true-face/tibia-official'
import { enqueueBazaarListPageJobs } from '@tibia-true-face/emq-enqueue'
import { bazaarListPageDelayMs } from '@tibia-true-face/shared'
import type { WorkerJobContext } from '../../emq/context'
import { runBazaarPollServerSaveGate } from '../bazaar-poll-gate'

export async function runPollJob(
  ctx: WorkerJobContext,
  tibiaOfficialQueue: Queue,
): Promise<
  { listPagesEnqueued: number; lastPageIndex: number } | { listPagesEnqueued: 0; skip: string }
> {
  const gate = runBazaarPollServerSaveGate(ctx)
  if (!gate.ok) {
    return { listPagesEnqueued: 0, skip: gate.skip }
  }

  const maxPages = ctx.config.bazaar.poll.maxListPages
  const { lastPageIndex } = await resolveAuctionListLastPageIndex({
    listSubtopic: CHARACTER_TRADE_SUBTOPIC_CURRENT,
    maxPages: maxPages > 0 ? maxPages : undefined,
  })

  const listPagesEnqueued = await enqueueBazaarListPageJobs(
    tibiaOfficialQueue,
    lastPageIndex,
    { pageDelayMs: bazaarListPageDelayMs() },
  )

  console.log(
    `[bazaar] poll planned list_pages=${String(listPagesEnqueued)} last_page=${String(lastPageIndex)}`,
  )

  return { listPagesEnqueued, lastPageIndex }
}
