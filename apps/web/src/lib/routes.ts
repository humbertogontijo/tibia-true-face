/**
 * Character snowflake ids are base64url strings in the app (see `@tibia-true-face/shared/snowflakeCodec`).
 * The API also accepts decimal strings for compatibility.
 */
export function publicCharacterPath(characterId: string) {
  return `/characters/${encodeURIComponent(characterId)}`
}

/** Edit URL: public profile path + `/edit` (same id segment). */
export function accountCharacterEditPath(characterId: string) {
  return `/characters/${encodeURIComponent(characterId)}/edit`
}

/** Official Tibia.com character bazaar auction detail page. */
export function tibiaOfficialBazaarAuctionUrl(auctionId: number): string {
  return `https://www.tibia.com/charactertrade/?subtopic=currentcharactertrades&page=details&auctionid=${auctionId}`
}
