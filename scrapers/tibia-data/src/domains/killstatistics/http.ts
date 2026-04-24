import { fetchHtmlIso8859, TIBIA_SITE_ROOT } from '../../tibiaCom/fetchHtmlIso8859'

export const KILL_STATISTICS_BASE =
  'https://www.tibia.com/community/?subtopic=killstatistics' as const

export function killStatisticsPageUrl(worldName: string): string {
  const w = encodeURIComponent(worldName)
  return `${KILL_STATISTICS_BASE}&world=${w}`
}

/**
 * Fetches the kill-statistics HTML for a world (ISO-8859-1, same as Tibia public pages).
 */
export async function fetchKillStatisticsPage(worldName: string): Promise<string> {
  const url = killStatisticsPageUrl(worldName)
  return fetchHtmlIso8859(url, { referer: TIBIA_SITE_ROOT })
}
