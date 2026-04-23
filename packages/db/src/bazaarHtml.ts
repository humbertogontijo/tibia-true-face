import { createHash } from 'node:crypto'

/** SHA-256 of raw auction page HTML (stored on `auctions.html_sha256`). */
export function hashBazaarAuctionHtml(html: string): string {
  return createHash('sha256').update(html, 'utf8').digest('hex')
}
