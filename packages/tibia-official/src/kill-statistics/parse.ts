import * as cheerio from 'cheerio'
import type { BossKills } from './types'

/**
 * Heuristic: the real page has a “Kill Statistics” caption; missing means maintenance/redirect.
 */
export function isKillStatisticsPageValid(html: string): boolean {
  const $ = cheerio.load(html)
  return $('.Text:contains("Kill Statistics")').length > 0
}

/**
 * Map boss display name → last-day kill counts. Throws if the page is not a valid stats page.
 * Rows use `.Odd` / `.Even` and three columns: name, players killed, killed by players.
 */
export function parseLastDayBossKills(html: string): Record<string, BossKills> {
  if (!isKillStatisticsPageValid(html)) {
    throw new Error(
      'kill statistics: page missing “Kill Statistics” (maintenance or invalid response)',
    )
  }
  const $ = cheerio.load(html)
  const out: Record<string, BossKills> = {}
  $('.Odd, .Even').each((_, el) => {
    const tds = $(el).find('td')
    if (tds.length < 3) return
    const name = tds.eq(0).text().replace(/\s+/g, ' ').trim()
    if (!name) return
    const playersKilled = Number(tds.eq(1).text().replace(/[^\d-]/g, '')) || 0
    const killedByPlayers = Number(tds.eq(2).text().replace(/[^\d-]/g, '')) || 0
    out[name] = { playersKilled, killedByPlayers }
  })
  return out
}

/** World options from the world `<select>` (values are used in `&world=`). */
export function parseKillStatisticsWorldOptions(html: string): string[] {
  const $ = cheerio.load(html)
  const names: string[] = []
  $('select[name="world"] option').each((_, el) => {
    const value = $(el).attr('value')?.trim()
    if (value) names.push(value)
  })
  return names
}
