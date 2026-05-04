/** Single logical queue: Tibia.com character trade jobs (elephantmq queue `bazaar`). */
export const bazaarQueueName = 'bazaar' as const

/** elephantmq job `name` values for the tibia-official (character trade) worker. */
export const bazaarTaskIdentifiers = {
  POLL: 'bazaar_poll',
  PAST_POLL: 'bazaar_past_poll',
  PARSE: 'bazaar_parse',
} as const

/** Smaller priority value runs first (elephantmq: 0 = highest priority). */
export const bazaarJobPriority = {
  /** On-demand parse (e.g. user-triggered refresh) — jumps ahead of scheduled parse jobs. */
  PARSE_HIGH: 0,
  PARSE: 1,
  PAST_POLL: 2,
  POLL: 3,
} as const

export const bazaarSharedJobOpts = {
  maxAttempts: 3 as const,
}

/** Matches Tibia `subtopic=` for character trade list/detail URLs. */
export type BazaarCharacterTradeSubtopic =
  | 'currentcharactertrades'
  | 'pastcharactertrades'

export type BazaarParseJobPayload = {
  auctionId: number
  characterTradeSubtopic?: BazaarCharacterTradeSubtopic
}

export type BuildAuctionParsePayloadOptions = {
  characterTradeSubtopic?: BazaarCharacterTradeSubtopic
}

export function buildAuctionParsePayload(
  auctionId: number,
  options?: BuildAuctionParsePayloadOptions,
): BazaarParseJobPayload {
  return options?.characterTradeSubtopic
    ? { auctionId, characterTradeSubtopic: options.characterTradeSubtopic }
    : { auctionId }
}
