import { bossStatistics } from '../bossSpawnSchema'
import { trackedBossTokens, type BossToken } from '../trackedBosses'
import type { BossAppearanceState, TrackedKillCounts } from '../appearanceTypes'
import { serverSaveDayTimestampMs } from './exevoTime'
import { multinameKillStatRowNames } from './multinameAliases'

/**
 * Deterministic 64-bit hex fingerprint of JSON (FNV-1a ×2). Browser-safe — no `node:crypto`
 * (this module is re-exported from the shared package root and may load in the Next.js client).
 */
function stableKillJsonHashHex(obj: object): string {
  const s = JSON.stringify(obj)
  let a = 2_166_136_261
  for (let i = 0; i < s.length; i += 1) {
    a ^= s.charCodeAt(i)
    a = Math.imul(a, 16_777_619) >>> 0
  }
  let b = 815_678_364
  for (let j = s.length - 1; j >= 0; j -= 1) {
    b ^= s.charCodeAt(j)
    b = Math.imul(b, 2_246_822_519) >>> 0
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')
}

/**
 * Kill-stat race name(s) to sum into one tracked token.
 *
 * - Multiform bosses: explicit lists in {@link multinameKillStatRowNames}.
 * - Else: the token key itself (Tibia.com race, often plural e.g. `draptors`).
 * - When the UI display name differs (singulars, Latin mismatches), also accept
 *   that string so alternate sources still match.
 */
export function killStatRaceNamesForToken(
  token: BossToken,
): readonly string[] {
  const multi = multinameKillStatRowNames.get(token)
  if (multi) return multi
  const display = trackedBossTokens[token]
  if (token === display) return [token]
  return [token, display]
}

/** Tokens whose kill-stat race name ≠ display name (`draptors` → Draptor, …). */
export function trackedBossTokensWithKillStatAliases(): BossToken[] {
  return (Object.keys(trackedBossTokens) as BossToken[]).filter(
    (token) => token !== trackedBossTokens[token],
  )
}

/**
 * Map kill-stat page names → one row per tracked token (exevo `normalizeBossKills`).
 *
 * `trackedBossTokens` keys are Tibia.com / tibiamaps kill-stat **race** names
 * (e.g. `draptors`); values are UI display names (e.g. `Draptor`).
 */
export function normalizeBossKillsForTracked(
  raw: Record<string, TrackedKillCounts>,
): Record<BossToken, TrackedKillCounts> {
  const out = {} as Record<BossToken, TrackedKillCounts>
  for (const token of Object.keys(trackedBossTokens) as BossToken[]) {
    let playersKilled = 0
    let killedByPlayers = 0
    for (const name of killStatRaceNamesForToken(token)) {
      const row = raw[name] ?? { playersKilled: 0, killedByPlayers: 0 }
      playersKilled += row.playersKilled
      killedByPlayers += row.killedByPlayers
    }
    out[token] = { playersKilled, killedByPlayers }
  }
  return out
}

export function createEmptyBossAppearanceState(
  server: string,
): BossAppearanceState {
  const bosses: BossAppearanceState['bosses'] = {}
  for (const token of Object.keys(trackedBossTokens) as BossToken[]) {
    bosses[token] = {
      name: trackedBossTokens[token],
      appearences: [],
    }
  }
  return {
    server,
    latest: { hash: '', timestamp: 0 },
    lastKillStatsDateYmd: undefined,
    bosses,
  }
}

/** Copy state with an updated tibiamaps day watermark. */
export function withLastKillStatsDateYmd(
  state: BossAppearanceState,
  dateYmd: string,
): BossAppearanceState {
  if (state.lastKillStatsDateYmd === dateYmd) return state
  return { ...state, lastKillStatsDateYmd: dateYmd }
}

/**
 * If kill-stat data changed vs last run, append server-save-day timestamps (exevo `feedData`).
 * Pass `at` when feeding a historical daily snapshot (e.g. tibiamaps date file).
 */
export function feedBossAppearanceState(
  state: BossAppearanceState,
  rawKills: Record<string, TrackedKillCounts>,
  at: Date = new Date(),
): { next: BossAppearanceState; didUpdate: boolean } {
  const normalized = normalizeBossKillsForTracked(rawKills)
  const newestHash = stableKillJsonHashHex(normalized)
  if (state.latest.hash === newestHash) {
    return { next: state, didUpdate: false }
  }

  const next: BossAppearanceState = {
    server: state.server,
    latest: { ...state.latest },
    bosses: { ...state.bosses },
  }
  for (const token of Object.keys(next.bosses) as BossToken[]) {
    next.bosses[token] = {
      name: state.bosses[token].name,
      appearences: [...state.bosses[token].appearences],
    }
  }

  const ssMs = serverSaveDayTimestampMs(at)

  for (const token of Object.keys(normalized) as BossToken[]) {
    const { playersKilled, killedByPlayers } = normalized[token]
    const appeared = playersKilled + killedByPlayers > 0
    if (!appeared) continue
    const display = trackedBossTokens[token]
    const schema = bossStatistics.get(display)
    const appearencesCount = schema?.spawnCount
      ? Math.max(killedByPlayers, 1)
      : 1
    for (let i = 0; i < appearencesCount; i += 1) {
      next.bosses[token].appearences.push(ssMs)
    }
  }

  next.latest = { hash: newestHash, timestamp: ssMs }
  return { next, didUpdate: true }
}
