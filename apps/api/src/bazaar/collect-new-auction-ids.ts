import {
  type CharacterTradeSubtopic,
  forEachAuctionListPage,
} from '@tibiagram/tibia-official'
import { updateAuctionsFromListBlocks } from '@tibiagram/db'
import { auctions } from '@tibiagram/db/schema'
import { bazaarListPageDelayMs } from '@tibiagram/shared'
import type { BazaarWorkerCtx } from '../graphile/context'

export type NewAuctionIdsPageInfo = {
  pageIndex: number
  lastPageIndex: number
  newIds: number[]
}

export async function collectNewAuctionIdsFromList(
  ctx: BazaarWorkerCtx,
  options: {
    listSubtopic: CharacterTradeSubtopic
    logPrefix: string
    onPageNewIds: (info: NewAuctionIdsPageInfo) => void | Promise<void>
  },
): Promise<number> {
  const pageDelayMs = bazaarListPageDelayMs()
  const rows = await ctx.db
    .select({ id: auctions.auctionId })
    .from(auctions)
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
        console.log(
          `[${options.logPrefix}] page ${pageIndex}/${lastPageIndex} → ${pageNew.length} new auction(s) (total new ${totalNew})`,
        )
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
