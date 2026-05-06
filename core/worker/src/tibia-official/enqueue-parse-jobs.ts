import {
  buildAuctionParsePayload,
  type BazaarParseJobPayload,
} from '@tibia-true-face/emq-enqueue'

export function payloadsForAuctionIds(
  auctionIds: number[],
  characterTradeSubtopic?: BazaarParseJobPayload['characterTradeSubtopic'],
): BazaarParseJobPayload[] {
  return auctionIds.map((id) =>
    buildAuctionParsePayload(id, { characterTradeSubtopic }),
  )
}
