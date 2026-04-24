/**
 * Tibia “Game World Overview” page (world list / online counts).
 */
import * as cheerio from 'cheerio'
import type { CheerioAPI } from 'cheerio'
import type { Element } from 'domhandler'
import { fetchHtmlIso8859, WORLDS_LIST_URL } from './http'

export async function fetchWorldsListHtml(): Promise<string> {
  return fetchHtmlIso8859(WORLDS_LIST_URL)
}

function worldsPageError($: CheerioAPI): boolean {
  const title = $('.Text:contains("Game World Overview")').html()
  return !title
}

function onlineCountForRow(element: Element, $: cheerio.CheerioAPI): number | null {
  const raw = Number($(element).find('td:nth-child(2)').text().replaceAll(',', ''))
  return Number.isNaN(raw) ? null : raw
}

export type WorldRowOnline = {
  serverName: string
  onlineCount: number | null
}

/**
 * Any `null` online count means unparsable / effectively offline (same idea as per-row server health).
 */
export function parseWorldsOnlineRows(html: string): WorldRowOnline[] {
  const $ = cheerio.load(html)
  if (worldsPageError($)) {
    throw new Error('worlds_list: maintenance_or_invalid_page')
  }

  const out: WorldRowOnline[] = []
  $('.Odd, .Even').each((_, element) => {
    const name = $(element).find('td:nth-child(1)').text().trim()
    out.push({
      serverName: name,
      onlineCount: onlineCountForRow(element as Element, $),
    })
  })
  return out
}

export function worldsListHasUnknownOrOfflineCount(rows: WorldRowOnline[]): boolean {
  return rows.some((r) => r.onlineCount === null)
}
