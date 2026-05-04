import {
  type CharacterTradeSubtopic,
  forEachAuctionListPage,
} from '@tibia-true-face/tibia-official'
import { updateAuctionsFromListBlocks } from '@tibia-true-face/db'
import { auction } from '@tibia-true-face/db/schema'
import { bazaarListPageDelayMs } from '@tibia-true-face/shared'
import type { WorkerJobContext } from '../emq/context'

export type NewAuctionIdsPageInfo = {
  pageIndex: number
  lastPageIndex: number
  newIds: number[]
}

export async function collectNewAuctionIdsFromList(
  ctx: WorkerJobContext,
  options: {
    listSubtopic: CharacterTradeSubtopic
    onPageNewIds: (info: NewAuctionIdsPageInfo) => void | Promise<void>
  },
): Promise<number> {
  const pageDelayMs = bazaarListPageDelayMs()
  const rows = await ctx.db
    .select({ id: auction.auctionId })
    .from(auction)
  const known = new Set(rows.map((r) => r.id))
  let totalNew = 0

  await forEachAuctionListPage({
    listSubtopic: options.listSubtopic,
    pageDelayMs,
    onPage: async ({ pageIndex, lastPageIndex, blocks }) => {
      await updateAuctionsFromListBlocks(ctx.db, blocks)
      const pageNew = [
        ...new Set(blocks.map((b) => b.id).filter((id) => !known.has(id))),
      ]
      for (const id of pageNew) {
        known.add(id)
      }
      totalNew += pageNew.length
      if (pageNew.length > 0) {
        await options.onPageNewIds({
          pageIndex,
          lastPageIndex,
          newIds: pageNew,
        })
      }
    },
  })

  return totalNew
}
