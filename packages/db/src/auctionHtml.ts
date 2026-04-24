import { createHash } from 'node:crypto'

/** SHA-256 of raw auction page HTML (stored on `auction.html_sha256`). */
export function hashAuctionHtml(html: string): string {
  return createHash('sha256').update(html, 'utf8').digest('hex')
}
