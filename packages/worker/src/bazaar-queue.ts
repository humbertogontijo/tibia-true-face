/** Single logical queue: all Tibia-facing bazaar jobs run serially (Graphile `queue_name`). */
export const bazaarQueueName = 'bazaar' as const

/** DB-only rarity rebuilds use a separate queue so they can run alongside an idle bazaar queue. */
export const rarityCatalogQueueName = 'rarity_catalog' as const

/** Graphile Worker `task_identifier` values (registered in the API worker). */
export const bazaarTaskIdentifiers = {
  POLL: 'bazaar_poll',
  PAST_POLL: 'bazaar_past_poll',
  PARSE: 'bazaar_parse',
} as const

export const rarityCatalogTaskIdentifiers = {
  REBUILD: 'rarity_catalog_rebuild',
} as const

/** Graphile: smaller priority runs first (see `get_job` order by priority asc). */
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
