import {
  type CharacterTradeSubtopic,
  forEachAuctionListPage,
} from '@tibia-true-face/tibia-official'
import { updateAuctionsFromListBlocks } from '@tibia-true-face/db'
import { bazaarListPageDelayMs } from '@tibia-true-face/shared'
import type { WorkerJobContext } from '../emq/context'

export type AuctionListPageIdsInfo = {
  pageIndex: number
  lastPageIndex: number
  /** Distinct auction ids from this list page (parse enqueue attempted for each; elephantmq drops duplicates). */
  auctionIds: number[]
}

/**
 * Walks Tibia character-trade list pages: upserts list-derived auction fields each page, then calls back with distinct ids from that page so callers can enqueue parse jobs (stable job ids dedupe).
 *
 * @returns Count of parse enqueue attempts this run (one per distinct id per page; duplicates are dropped by elephantmq).
 */
export async function collectNewAuctionIdsFromList(
  ctx: WorkerJobContext,
  options: {
    listSubtopic: CharacterTradeSubtopic
    onPageAuctionIds: (info: AuctionListPageIdsInfo) => void | Promise<void>
  },
): Promise<number> {
  const pageDelayMs = bazaarListPageDelayMs()
  let totalParseEnqueueAttempts = 0

  await forEachAuctionListPage({
    listSubtopic: options.listSubtopic,
    pageDelayMs,
    onPage: async ({ pageIndex, lastPageIndex, blocks }) => {
      await updateAuctionsFromListBlocks(ctx.db, blocks)
      const auctionIds = [...new Set(blocks.map((b) => b.id))]
      totalParseEnqueueAttempts += auctionIds.length
      if (auctionIds.length > 0) {
        await options.onPageAuctionIds({
          pageIndex,
          lastPageIndex,
          auctionIds,
        })
      }
    },
  })

  return totalParseEnqueueAttempts
}
