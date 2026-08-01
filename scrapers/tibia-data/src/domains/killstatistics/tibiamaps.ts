/**
 * Kill statistics from [tibiamaps/tibia-kill-stats](https://github.com/tibiamaps/tibia-kill-stats)
 * (TibiaData-shaped daily JSON under `data/{world}/{YYYY-MM-DD}.json`).
 *
 * Historical days through 2025-12-04 live in the archived sibling repo
 * [tibia-kill-stats-from-2022-08-23-to-2025-12-04](https://github.com/tibiamaps/tibia-kill-stats-from-2022-08-23-to-2025-12-04).
 */

import type { BossKills } from './types'

export const TIBIAMAPS_KILL_STATS_REPO =
  'tibiamaps/tibia-kill-stats' as const

/** Archived historical dump (read-only; ends 2025-12-04). */
export const TIBIAMAPS_KILL_STATS_ARCHIVE_REPO =
  'tibiamaps/tibia-kill-stats-from-2022-08-23-to-2025-12-04' as const

/** First day present in the current tibiamaps kill-stats repo. */
export const TIBIAMAPS_KILL_STATS_START_DATE = '2025-12-06' as const

/** Inclusive range covered by {@link TIBIAMAPS_KILL_STATS_ARCHIVE_REPO}. */
export const TIBIAMAPS_KILL_STATS_ARCHIVE_START_DATE = '2022-08-23' as const
export const TIBIAMAPS_KILL_STATS_ARCHIVE_END_DATE = '2025-12-04' as const

/** Known missing days in the archive (404s; skip to avoid noise). */
export const TIBIAMAPS_KILL_STATS_ARCHIVE_MISSING_DATES = [
  '2023-02-28',
  '2023-05-21',
  '2023-12-11',
  '2024-08-25',
] as const

const RAW_CURRENT =
  `https://raw.githubusercontent.com/${TIBIAMAPS_KILL_STATS_REPO}/main` as const
const RAW_ARCHIVE =
  `https://raw.githubusercontent.com/${TIBIAMAPS_KILL_STATS_ARCHIVE_REPO}/main` as const

const DEFAULT_TIMEOUT_MS = 30_000

export type TibiaMapsKillStatsEntry = {
  race: string
  last_day_players_killed: number
  last_day_killed: number
  last_week_players_killed?: number
  last_week_killed?: number
}

export type TibiaMapsKillStatsDay = {
  killstatistics: {
    world: string
    entries: TibiaMapsKillStatsEntry[]
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const LATEST_LINK_RE = /^(\d{4}-\d{2}-\d{2})\.json\s*$/

const ARCHIVE_MISSING = new Set<string>(TIBIAMAPS_KILL_STATS_ARCHIVE_MISSING_DATES)

export function tibiaMapsWorldSlug(worldName: string): string {
  return worldName.trim().toLowerCase()
}

/** Which GitHub raw base hosts a given calendar day (null = neither repo). */
export function tibiaMapsRepoBaseForDate(dateYmd: string): string | null {
  if (!DATE_RE.test(dateYmd)) {
    throw new Error(`tibiamaps: invalid date ${dateYmd}`)
  }
  if (
    dateYmd >= TIBIAMAPS_KILL_STATS_ARCHIVE_START_DATE &&
    dateYmd <= TIBIAMAPS_KILL_STATS_ARCHIVE_END_DATE
  ) {
    return RAW_ARCHIVE
  }
  if (dateYmd >= TIBIAMAPS_KILL_STATS_START_DATE) {
    return RAW_CURRENT
  }
  return null
}

export function tibiaMapsKillStatsDayUrl(
  worldName: string,
  dateYmd: string,
): string {
  const base = tibiaMapsRepoBaseForDate(dateYmd)
  if (!base) {
    throw new Error(`tibiamaps: no repo for date ${dateYmd}`)
  }
  const world = encodeURIComponent(tibiaMapsWorldSlug(worldName))
  return `${base}/data/${world}/${dateYmd}.json`
}

export function tibiaMapsKillStatsLatestLinkUrl(worldName: string): string {
  const world = encodeURIComponent(tibiaMapsWorldSlug(worldName))
  return `${RAW_CURRENT}/data/${world}/latest.json`
}

/** Map tibiamaps / TibiaData entries → exevo-shaped last-day kill counts. */
export function bossKillsFromTibiaMapsDay(
  day: TibiaMapsKillStatsDay,
): Record<string, BossKills> {
  const out: Record<string, BossKills> = {}
  for (const entry of day.killstatistics.entries) {
    const name = entry.race.replace(/\s+/g, ' ').trim()
    if (!name) continue
    out[name] = {
      playersKilled: Number(entry.last_day_players_killed) || 0,
      killedByPlayers: Number(entry.last_day_killed) || 0,
    }
  }
  return out
}

export function parseTibiaMapsKillStatsDay(raw: unknown): TibiaMapsKillStatsDay {
  if (raw == null || typeof raw !== 'object') {
    throw new Error('tibiamaps: expected JSON object')
  }
  const root = raw as Record<string, unknown>
  const ks = root.killstatistics
  if (ks == null || typeof ks !== 'object') {
    throw new Error('tibiamaps: missing killstatistics')
  }
  const block = ks as Record<string, unknown>
  if (typeof block.world !== 'string' || !block.world.trim()) {
    throw new Error('tibiamaps: missing killstatistics.world')
  }
  if (!Array.isArray(block.entries)) {
    throw new Error('tibiamaps: missing killstatistics.entries')
  }
  return {
    killstatistics: {
      world: block.world.trim(),
      entries: block.entries.map((row, i) => {
        if (row == null || typeof row !== 'object') {
          throw new Error(`tibiamaps: invalid entry at ${i}`)
        }
        const e = row as Record<string, unknown>
        if (typeof e.race !== 'string') {
          throw new Error(`tibiamaps: entry ${i} missing race`)
        }
        return {
          race: e.race,
          last_day_players_killed: Number(e.last_day_players_killed) || 0,
          last_day_killed: Number(e.last_day_killed) || 0,
          last_week_players_killed:
            e.last_week_players_killed == null
              ? undefined
              : Number(e.last_week_players_killed) || 0,
          last_week_killed:
            e.last_week_killed == null
              ? undefined
              : Number(e.last_week_killed) || 0,
        }
      }),
    },
  }
}

async function fetchText(
  url: string,
  opts?: { timeoutMs?: number },
): Promise<{ ok: true; text: string } | { ok: false; status: number }> {
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: 'application/json, text/plain;q=0.9,*/*;q=0.8' },
  })
  if (res.status === 404) {
    return { ok: false, status: 404 }
  }
  if (!res.ok) {
    throw new Error(`tibiamaps fetch ${url}: HTTP ${String(res.status)}`)
  }
  return { ok: true, text: await res.text() }
}

/**
 * Resolve the symlink-style `latest.json` (often plain `YYYY-MM-DD.json` text on raw.githubusercontent).
 */
export async function resolveTibiaMapsLatestDate(
  worldName: string,
  opts?: { timeoutMs?: number },
): Promise<string | null> {
  const got = await fetchText(tibiaMapsKillStatsLatestLinkUrl(worldName), opts)
  if (!got.ok) return null
  const trimmed = got.text.trim()
  const link = LATEST_LINK_RE.exec(trimmed)
  if (link) return link[1]!
  try {
    const day = parseTibiaMapsKillStatsDay(JSON.parse(trimmed) as unknown)
    // Full JSON served for latest — caller still needs a date; unknown.
    void day
    return null
  } catch {
    return null
  }
}

export async function fetchTibiaMapsKillStatsDay(
  worldName: string,
  dateYmd: string,
  opts?: { timeoutMs?: number },
): Promise<TibiaMapsKillStatsDay | null> {
  if (ARCHIVE_MISSING.has(dateYmd)) return null
  if (!tibiaMapsRepoBaseForDate(dateYmd)) return null
  const got = await fetchText(tibiaMapsKillStatsDayUrl(worldName, dateYmd), opts)
  if (!got.ok) return null
  return parseTibiaMapsKillStatsDay(JSON.parse(got.text) as unknown)
}

/**
 * Fetch the newest day file for a world (`latest.json` → dated file, with date fallbacks).
 */
export async function fetchTibiaMapsLatestKillStats(
  worldName: string,
  opts?: {
    timeoutMs?: number
    /** Berlin calendar dates to try when `latest.json` is missing (newest first). */
    fallbackDates?: string[]
  },
): Promise<{ dateYmd: string; day: TibiaMapsKillStatsDay } | null> {
  const resolved = await resolveTibiaMapsLatestDate(worldName, opts)
  const candidates = [
    ...(resolved ? [resolved] : []),
    ...(opts?.fallbackDates ?? []),
  ]
  const seen = new Set<string>()
  for (const dateYmd of candidates) {
    if (!DATE_RE.test(dateYmd) || seen.has(dateYmd)) continue
    seen.add(dateYmd)
    const day = await fetchTibiaMapsKillStatsDay(worldName, dateYmd, opts)
    if (day) return { dateYmd, day }
  }
  return null
}

/** Add `deltaDays` to a YYYY-MM-DD using UTC calendar arithmetic. */
export function addDaysToDateYmd(dateYmd: string, deltaDays: number): string {
  if (!DATE_RE.test(dateYmd)) {
    throw new Error(`tibiamaps: invalid date ${dateYmd}`)
  }
  const [y, m, d] = dateYmd.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10)
}

/** Day after `dateYmd` (UTC calendar). */
export function nextDateYmd(dateYmd: string): string {
  return addDaysToDateYmd(dateYmd, 1)
}

/** Inclusive YYYY-MM-DD range (UTC calendar arithmetic). */
export function listDateYmdsInclusive(fromYmd: string, toYmd: string): string[] {
  if (!DATE_RE.test(fromYmd) || !DATE_RE.test(toYmd)) {
    throw new Error(`tibiamaps: invalid date range ${fromYmd}..${toYmd}`)
  }
  if (fromYmd > toYmd) return []
  const out: string[] = []
  let cur = fromYmd
  while (cur <= toYmd) {
    out.push(cur)
    cur = nextDateYmd(cur)
  }
  return out
}
