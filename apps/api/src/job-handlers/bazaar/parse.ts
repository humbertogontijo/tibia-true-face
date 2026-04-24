import { getAuctionHtml, parseBazaarAuctionPage } from '@tibiagram/tibia-official'
import { hashBazaarAuctionHtml, upsertFromBazaarAuction } from '@tibiagram/db'
import { bazaarDetailRequestDelayMs } from '@tibiagram/shared'
import type { BazaarParseJobPayload } from '@tibiagram/worker'
import type { BazaarWorkerCtx } from '../../graphile/context'

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export async function runParseJob(
  ctx: BazaarWorkerCtx,
  payload: BazaarParseJobPayload,
): Promise<{ characterId: string }> {
  const detailDelay = bazaarDetailRequestDelayMs()
  try {
    const { auctionId, characterTradeSubtopic } = payload
    const html = await getAuctionHtml(auctionId, { characterTradeSubtopic })
    const contentSha256 = hashBazaarAuctionHtml(html)
    const parsed = await parseBazaarAuctionPage(html, {
      requestDelay: detailDelay,
      characterTradeSubtopic,
    })
    if (parsed.auctionId !== auctionId) {
      throw new Error(
        `auction id mismatch: requested ${auctionId}, parsed ${parsed.auctionId}`,
      )
    }
    const char = await upsertFromBazaarAuction(ctx.db, parsed, {
      htmlSha256: contentSha256,
    })
    return { characterId: String(char.id) }
  } finally {
    await sleep(detailDelay)
  }
}
