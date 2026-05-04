import { getAuctionHtml, parseBazaarAuctionPage } from '@tibia-true-face/tibia-official'
import { hashAuctionHtml, upsertFromAuction } from '@tibia-true-face/db'
import { bazaarDetailRequestDelayMs } from '@tibia-true-face/shared'
import type { BazaarParseJobPayload } from '@tibia-true-face/emq-enqueue'
import type { WorkerJobContext } from '../../emq/context'

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export async function runParseJob(
  ctx: WorkerJobContext,
  payload: BazaarParseJobPayload,
): Promise<{ characterId: string }> {
  const detailDelay = bazaarDetailRequestDelayMs()
  try {
    const { auctionId, characterTradeSubtopic } = payload
    const html = await getAuctionHtml(auctionId, { characterTradeSubtopic })
    const contentSha256 = hashAuctionHtml(html)
    const parsed = await parseBazaarAuctionPage(html, {
      requestDelay: detailDelay,
      characterTradeSubtopic,
    })
    if (parsed.auctionId !== auctionId) {
      throw new Error(
        `auction id mismatch: requested ${auctionId}, parsed ${parsed.auctionId}`,
      )
    }
    const char = await upsertFromAuction(ctx.db, parsed, {
      htmlSha256: contentSha256,
    })
    return { characterId: String(char.id) }
  } finally {
    await sleep(detailDelay)
  }
}
