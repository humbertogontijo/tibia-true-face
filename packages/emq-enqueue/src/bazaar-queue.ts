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

/** Subtopic used when {@link BazaarParseJobPayload.characterTradeSubtopic} is omitted (worker treats as current trades). */
export const bazaarParsePayloadDefaultSubtopic: BazaarCharacterTradeSubtopic =
  'currentcharactertrades'

/**
 * Stable elephantmq `jobId` for one auction parse (`bazaar_parse_<auctionId>`; must not contain `:`
 * — elephantmq custom id validation).
 * Uses only {@link BazaarParseJobPayload.auctionId} so the same auction dedupes whether it appears
 * under current or past trades (`characterTradeSubtopic` is still stored on the job payload for scraping).
 * `Queue.add` with the same id does nothing while that job row still exists (including completed jobs).
 * Uses {@link bazaarParseEnqueueOpts} so a permanently failed parse row is removed and later polls can retry.
 */
export function bazaarParseJobId(payload: BazaarParseJobPayload): string {
  return `bazaar_parse_${payload.auctionId}`
}

/** Options merged into every `bazaar_parse` producer `add` call. */
export const bazaarParseEnqueueOpts = {
  removeOnFail: true as const,
}
