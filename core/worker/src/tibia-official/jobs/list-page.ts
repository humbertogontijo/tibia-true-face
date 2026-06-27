import type { Queue } from 'elephantmq'
import {
  CHARACTER_TRADE_SUBTOPIC_CURRENT,
  CHARACTER_TRADE_SUBTOPIC_PAST,
  fetchAuctionListPage,
} from '@tibia-true-face/tibia-official'
import { auctionWorkerState } from '@tibia-true-face/db/schema'
import { bazaarListPageDelayMs } from '@tibia-true-face/shared'
import type { BazaarListPageJobPayload } from '@tibia-true-face/emq-enqueue'
import { eq } from 'drizzle-orm'
import type { WorkerJobContext } from '../../emq/context'
import { PAST_LIST_INGEST_STATE_KEY } from '../constants'
import { processAuctionListPageBlocks } from '../process-list-page'

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

async function markPastListIngested(ctx: WorkerJobContext): Promise<void> {
  await ctx.db
    .insert(auctionWorkerState)
    .values({ key: PAST_LIST_INGEST_STATE_KEY, value: '1' })
    .onConflictDoUpdate({
      target: auctionWorkerState.key,
      set: { value: '1' },
    })
}

export async function runListPageJob(
  ctx: WorkerJobContext,
  tibiaOfficialQueue: Queue,
  payload: BazaarListPageJobPayload,
): Promise<{ parseEnqueued: number }> {
  const listSubtopic =
    payload.characterTradeSubtopic ?? CHARACTER_TRADE_SUBTOPIC_CURRENT
  const pageDelayMs = bazaarListPageDelayMs()
  try {
    const blocks = await fetchAuctionListPage(payload.pageIndex, listSubtopic)
    const result = await processAuctionListPageBlocks(
      ctx,
      tibiaOfficialQueue,
      blocks,
      payload,
    )
    if (
      listSubtopic === CHARACTER_TRADE_SUBTOPIC_PAST &&
      payload.pageIndex === payload.lastPageIndex
    ) {
      await markPastListIngested(ctx)
    }
    return result
  } finally {
    await sleep(pageDelayMs)
  }
}
