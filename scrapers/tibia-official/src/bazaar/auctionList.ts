/**
 * Auction list HTML parsing (Tibia auction list markup; Unlicense reference).
 */
import * as cheerio from 'cheerio'
import type { CheerioAPI } from 'cheerio'
import type { Element } from 'domhandler'
import {
  AUCTION_LIST_FIRST_PAGE,
  auctionListFirstPageUrl,
  auctionListPageUrl,
  type CharacterTradeSubtopic,
  CHARACTER_TRADE_SUBTOPIC_CURRENT,
  fetchHtmlIso8859,
} from './http'
import type { AuctionListBlock } from './types'

function stringToNumber(text: string): number {
  return +text.replace(/,/g, '')
}

function listPageError($: CheerioAPI): boolean {
  const filterTitle = $('.Text:contains("Filter Auctions")').html()
  return !filterTitle
}

function exitIfMaintenance(isBad: () => boolean): void {
  if (isBad()) {
    throw new Error('auction_list: maintenance_or_invalid_page')
  }
}

function auctionIdFromBlock(element: Element, $: CheerioAPI): number {
  const el = $(element)
  const href = el.find('.AuctionCharacterName a').attr('href')
  if (!href) throw new Error('auction_list: missing auction link')
  const u = new URL(href, 'https://www.tibia.com')
  const id = u.searchParams.get('auctionid')
  if (!id) throw new Error('auction_list: missing auctionid')
  return +id
}

function hasBeenBidded(element: Element, $: CheerioAPI): boolean {
  const el = $(element)
  const auctionStatus = el.find('.AuctionInfo').text()
  if (auctionStatus === 'cancelled') {
    return false
  }

  const bidElement = el.find('.ShortAuctionDataBidRow')
  const [bidText] = bidElement.text().split(':')

  const biddedTexts = ['Winning Bid', 'Current Bid']
  return biddedTexts.includes(bidText.trim())
}

function bidValue(element: Element, $: CheerioAPI): number {
  const el = $(element)
  const bidText = el.find('.ShortAuctionDataValue b').text()
  return stringToNumber(bidText)
}

export function parseLastPageIndex(html: string): number {
  const $ = cheerio.load(html)
  exitIfMaintenance(() => listPageError($))

  try {
    const lastPageElement = $('.PageNavigation .PageLink:last-child a').first()
    const href = lastPageElement.attr('href')
    if (!href) return -1
    const u = new URL(href, 'https://www.tibia.com')
    const p = u.searchParams.get('currentpage')
    if (!p) return -1
    return +p
  } catch {
    return -1
  }
}

export function parseAuctionBlocks(html: string): AuctionListBlock[] {
  const $ = cheerio.load(html)
  exitIfMaintenance(() => listPageError($))

  const blocks = $('.Auction')
  const out: AuctionListBlock[] = []
  blocks.each((_, element) => {
    out.push({
      id: auctionIdFromBlock(element, $),
      hasBeenBidded: hasBeenBidded(element, $),
      bidValue: bidValue(element, $),
    })
  })
  return out
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export type FetchCurrentAuctionBlocksOptions = {
  /** Delay between list page requests (ms). */
  pageDelayMs?: number
}

export type AuctionListPageInfo = {
  pageIndex: number
  lastPageIndex: number
  blocks: AuctionListBlock[]
}

export type ForEachAuctionListPageOptions = {
  pageDelayMs?: number
  /** When > 0, stop after this many list pages (dev / smoke tests). */
  maxPages?: number
  /**
   * Which auction list to walk (current vs auction history). Markup matches; only `subtopic` differs.
   * @default {@link CHARACTER_TRADE_SUBTOPIC_CURRENT}
   */
  listSubtopic?: CharacterTradeSubtopic
  /** Invoked after each list page is fetched and parsed (enables incremental ingest). */
  onPage: (info: AuctionListPageInfo) => void | Promise<void>
}

/**
 * Walks Tibia’s auction list one page at a time, calling `onPage` after each HTTP response
 * (before waiting for the next page’s delay / fetch).
 */
export async function fetchAuctionListPage(
  pageIndex: number,
  listSubtopic: CharacterTradeSubtopic = CHARACTER_TRADE_SUBTOPIC_CURRENT,
): Promise<AuctionListBlock[]> {
  if (pageIndex < 1) {
    throw new Error('auction_list: pageIndex must be >= 1')
  }
  const listFirstPage =
    listSubtopic === CHARACTER_TRADE_SUBTOPIC_CURRENT
      ? AUCTION_LIST_FIRST_PAGE
      : auctionListFirstPageUrl(listSubtopic)
  const html =
    pageIndex === 1
      ? await fetchHtmlIso8859(listFirstPage)
      : await fetchHtmlIso8859(auctionListPageUrl(pageIndex, listSubtopic), {
          referer: listFirstPage,
        })
  return parseAuctionBlocks(html)
}

/** Fetches page 1 only and returns the last list page index (respects `maxPages` cap). */
export async function resolveAuctionListLastPageIndex(options: {
  listSubtopic?: CharacterTradeSubtopic
  maxPages?: number
}): Promise<{ lastPageIndex: number }> {
  const listSubtopic = options.listSubtopic ?? CHARACTER_TRADE_SUBTOPIC_CURRENT
  const listFirstPage =
    listSubtopic === CHARACTER_TRADE_SUBTOPIC_CURRENT
      ? AUCTION_LIST_FIRST_PAGE
      : auctionListFirstPageUrl(listSubtopic)
  const firstHtml = await fetchHtmlIso8859(listFirstPage)
  const lastPage = parseLastPageIndex(firstHtml)
  if (lastPage < 1) {
    throw new Error('auction_list: could not determine last page index')
  }
  const cap = options.maxPages ?? 0
  const lastPageIndex = cap > 0 ? Math.min(lastPage, cap) : lastPage
  return { lastPageIndex }
}

export async function forEachAuctionListPage(
  options: ForEachAuctionListPageOptions,
): Promise<void> {
  const pageDelayMs = options.pageDelayMs ?? 1000
  const listSubtopic = options.listSubtopic ?? CHARACTER_TRADE_SUBTOPIC_CURRENT
  const listFirstPage =
    listSubtopic === CHARACTER_TRADE_SUBTOPIC_CURRENT
      ? AUCTION_LIST_FIRST_PAGE
      : auctionListFirstPageUrl(listSubtopic)
  const firstHtml = await fetchHtmlIso8859(listFirstPage)
  const lastPage = parseLastPageIndex(firstHtml)
  if (lastPage < 1) {
    throw new Error('auction_list: could not determine last page index')
  }

  const maxPages = options.maxPages ?? 0
  const lastPageIndex =
    maxPages > 0 ? Math.min(lastPage, maxPages) : lastPage

  await options.onPage({
    pageIndex: 1,
    lastPageIndex,
    blocks: parseAuctionBlocks(firstHtml),
  })

  for (let page = 2; page <= lastPageIndex; page++) {
    await sleep(pageDelayMs)
    const html = await fetchHtmlIso8859(auctionListPageUrl(page, listSubtopic), {
      referer: listFirstPage,
    })
    await options.onPage({
      pageIndex: page,
      lastPageIndex,
      blocks: parseAuctionBlocks(html),
    })
  }
}

/**
 * Loads all auction summary rows from Tibia’s current character trade list (all pages).
 */
export async function fetchCurrentAuctionBlocks(
  options?: FetchCurrentAuctionBlocksOptions,
): Promise<AuctionListBlock[]> {
  const all: AuctionListBlock[] = []
  await forEachAuctionListPage({
    pageDelayMs: options?.pageDelayMs,
    onPage: ({ blocks }) => {
      all.push(...blocks)
    },
  })
  return all
}
