/** URL / route segment prefix for bazaar auction compare subjects (Tibia `auctionid`). */
export const COMPARE_AUCTION_ID_PREFIX = 'auction-'

export type CompareSubjectKind = 'character' | 'auction'

export type ParsedCompareSubjectId =
  | { kind: 'character'; id: string }
  | { kind: 'auction'; tibiaAuctionId: number }

export function formatAuctionCompareSubjectId(tibiaAuctionId: number): string {
  return `${COMPARE_AUCTION_ID_PREFIX}${tibiaAuctionId}`
}

/** Parse a compare route segment: snowflake character id or `auction-{tibiaAuctionId}`. */
export function parseCompareSubjectId(raw: string): ParsedCompareSubjectId | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (trimmed.startsWith(COMPARE_AUCTION_ID_PREFIX)) {
    const n = Number.parseInt(trimmed.slice(COMPARE_AUCTION_ID_PREFIX.length), 10)
    if (!Number.isFinite(n) || n <= 0) return null
    return { kind: 'auction', tibiaAuctionId: n }
  }
  return { kind: 'character', id: trimmed }
}

export function isAuctionCompareSubjectId(raw: string): boolean {
  return parseCompareSubjectId(raw)?.kind === 'auction'
}
