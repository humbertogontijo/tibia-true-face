import {
  type CharacterTradeSubtopic,
  forEachAuctionListPage,
} from '@tibia-true-face/tibia-official'
import { auctionIdsNotYetInDb, updateAuctionsFromListBlocks } from '@tibia-true-face/db'
import { bazaarListPageDelayMs } from '@tibia-true-face/shared'
import type { WorkerJobContext } from '../emq/context'

export type AuctionListPageIdsInfo = {
  pageIndex: number
  lastPageIndex: number
  /** Distinct ids on this list page that still need a first full parse (exevo `newAuctionIds`). */
  auctionIds: number[]
}

/**
 * Walks Tibia character-trade list pages (exevo order: list HTTP first, detail later):
 * updates bid fields for known rows each page, then enqueues parse only for ids not yet in `auction`.
 *
 * @returns Count of parse jobs enqueued this run.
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
      const pageIds = [...new Set(blocks.map((b) => b.id))]
      const auctionIds = await auctionIdsNotYetInDb(ctx.db, pageIds)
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
