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
import {
  PAST_LIST_INGEST_STATE_KEY,
  PAST_LIST_PAGES_PROGRESS_KEY,
} from '../constants'
import { processAuctionListPageBlocks } from '../process-list-page'

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

async function loadPastListCompletedPages(ctx: WorkerJobContext): Promise<Set<number>> {
  const [row] = await ctx.db
    .select({ value: auctionWorkerState.value })
    .from(auctionWorkerState)
    .where(eq(auctionWorkerState.key, PAST_LIST_PAGES_PROGRESS_KEY))
    .limit(1)
  if (!row?.value) return new Set()
  try {
    const parsed = JSON.parse(row.value) as unknown
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((n): n is number => typeof n === 'number'))
  } catch {
    return new Set()
  }
}

async function savePastListCompletedPages(
  ctx: WorkerJobContext,
  pages: Set<number>,
): Promise<void> {
  const value = JSON.stringify([...pages].sort((a, b) => a - b))
  await ctx.db
    .insert(auctionWorkerState)
    .values({ key: PAST_LIST_PAGES_PROGRESS_KEY, value })
    .onConflictDoUpdate({
      target: auctionWorkerState.key,
      set: { value },
    })
}

async function markPastListIngested(ctx: WorkerJobContext): Promise<void> {
  await ctx.db
    .insert(auctionWorkerState)
    .values({ key: PAST_LIST_INGEST_STATE_KEY, value: '1' })
    .onConflictDoUpdate({
      target: auctionWorkerState.key,
      set: { value: '1' },
    })
}

async function recordPastListPageComplete(
  ctx: WorkerJobContext,
  pageIndex: number,
  lastPageIndex: number,
): Promise<void> {
  const pages = await loadPastListCompletedPages(ctx)
  pages.add(pageIndex)
  await savePastListCompletedPages(ctx, pages)

  const expectedPages = lastPageIndex + 1
  if (pages.size >= expectedPages) {
    for (let i = 0; i <= lastPageIndex; i++) {
      if (!pages.has(i)) return
    }
    await markPastListIngested(ctx)
  }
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
    if (listSubtopic === CHARACTER_TRADE_SUBTOPIC_PAST) {
      await recordPastListPageComplete(
        ctx,
        payload.pageIndex,
        payload.lastPageIndex,
      )
    }
    return result
  } finally {
    await sleep(pageDelayMs)
  }
}
