/** Tibia.com HTML scraping (elephantmq queue `tibia_official`). */
export const tibiaOfficialQueueName = 'tibia_official' as const

/** elephantmq job `name` values grouped by domain on the tibia-official worker. */
export const tibiaOfficialTaskIdentifiers = {
  bazaar: {
    /** Plan list pagination and enqueue {@link LIST_PAGE} jobs. */
    POLL: 'bazaar_poll',
    PAST_POLL: 'bazaar_past_poll',
    /** Fetch one auction list page and enqueue {@link PARSE} for new ids. */
    LIST_PAGE: 'bazaar_list_page',
    PARSE: 'bazaar_parse',
  },
  killStatistics: {
    /** Boss chances from tibiamaps/tibia-kill-stats; was Tibia.com HTML scrape. */
    REBUILD: 'bazaar_kill_statistics',
  },
  observer: {
    /** Tibia Observer mini world change sync. */
    MWC_SYNC: 'observer_mwc_sync',
  },
} as const

/** Smaller priority value runs first (elephantmq: 0 = highest priority). */
export const tibiaOfficialJobPriority = {
  bazaar: {
    /** On-demand parse (user-triggered refresh). */
    PARSE_HIGH: 0,
    /** Scheduled parse — finish ingesting known auctions before more list work. */
    PARSE: 1,
    LIST_PAGE: 2,
    POLL: 3,
    PAST_POLL: 4,
  },
  killStatistics: {
    REBUILD: 5,
  },
  observer: {
    MWC_SYNC: 6,
  },
} as const

export const tibiaOfficialSharedJobOpts = {
  maxAttempts: 3 as const,
}

/** At most one list-plan job active; overlapping ticks stash one follow-up. */
export const bazaarPollDeduplication = {
  id: 'bazaar_poll',
  keepLastIfActive: true,
} as const

/** At most one MWC sync active; overlapping 5-minute ticks stash one follow-up. */
export const observerMwcDeduplication = {
  id: 'observer_mwc_sync',
  keepLastIfActive: true,
} as const

/** Matches Tibia `subtopic=` for character trade list/detail URLs. */
export type BazaarCharacterTradeSubtopic =
  | 'currentcharactertrades'
  | 'pastcharactertrades'

export type BazaarListPageJobPayload = {
  pageIndex: number
  lastPageIndex: number
  characterTradeSubtopic?: BazaarCharacterTradeSubtopic
}

export type BazaarParseJobPayload = {
  auctionId: number
  characterTradeSubtopic?: BazaarCharacterTradeSubtopic
}

export type BuildAuctionParsePayloadOptions = {
  characterTradeSubtopic?: BazaarCharacterTradeSubtopic
}

export function bazaarListPageSubtopicKey(
  subtopic: BazaarCharacterTradeSubtopic = 'currentcharactertrades',
): 'current' | 'past' {
  return subtopic === 'pastcharactertrades' ? 'past' : 'current'
}

export function buildBazaarListPagePayload(
  pageIndex: number,
  lastPageIndex: number,
  characterTradeSubtopic?: BazaarCharacterTradeSubtopic,
): BazaarListPageJobPayload {
  return characterTradeSubtopic
    ? { pageIndex, lastPageIndex, characterTradeSubtopic }
    : { pageIndex, lastPageIndex }
}

export function buildAuctionParsePayload(
  auctionId: number,
  options?: BuildAuctionParsePayloadOptions,
): BazaarParseJobPayload {
  return options?.characterTradeSubtopic
    ? { auctionId, characterTradeSubtopic: options.characterTradeSubtopic }
    : { auctionId }
}

export const bazaarParsePayloadDefaultSubtopic: BazaarCharacterTradeSubtopic =
  'currentcharactertrades'

export function bazaarListPageJobId(payload: BazaarListPageJobPayload): string {
  const sub = bazaarListPageSubtopicKey(
    payload.characterTradeSubtopic ?? bazaarParsePayloadDefaultSubtopic,
  )
  return `bazaar_list_page_${sub}_${payload.pageIndex}`
}

export function bazaarParseJobId(payload: BazaarParseJobPayload): string {
  return `bazaar_parse_${payload.auctionId}`
}

/** Drop completed/failed rows so the next poll cycle can re-enqueue the same page slot. */
export const bazaarListPageEnqueueOpts = {
  removeOnComplete: true as const,
  removeOnFail: true as const,
}

/** Drop completed/failed rows so missing auctions can be re-enqueued after truncate or retry. */
export const bazaarParseEnqueueOpts = {
  removeOnComplete: true as const,
  removeOnFail: true as const,
}
