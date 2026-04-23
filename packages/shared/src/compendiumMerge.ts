import { bestiarySlugForAuctionName, bosstiarySlugForAuctionName } from './catalog/catalogLookup'
import type {
  BestiaryEntry,
  BestiaryProgress,
  BosstiaryEntry,
  BosstiaryProgress,
} from './bestiaryBosstiary'

export function normalizeBestiaryEntrySlug(entry: BestiaryEntry): string {
  const s = entry.slug?.trim()
  if (s) return s
  return bestiarySlugForAuctionName(entry.name)
}

export function normalizeBosstiaryEntrySlug(entry: BosstiaryEntry): string {
  const s = entry.slug?.trim()
  if (s) return s
  return bosstiarySlugForAuctionName(entry.name)
}

/** Union of bazaar achievement lists; order not preserved (sorted not required). */
export function mergeBazaarAchievementSlugs(
  stored: string[] | null | undefined,
  incoming: string[],
): string[] {
  return [...new Set([...(stored ?? []), ...incoming])].filter(Boolean)
}

function pickBetterBestiary(a: BestiaryEntry, b: BestiaryEntry): BestiaryEntry {
  if (a.step !== b.step) return a.step > b.step ? a : b
  if (a.kills !== b.kills) return a.kills > b.kills ? a : b
  return b
}

function mergeTwoBestiaryEntries(a: BestiaryEntry, b: BestiaryEntry): BestiaryEntry {
  const base = pickBetterBestiary(a, b)
  const other = base === a ? b : a
  return {
    ...base,
    masteryUnlocked: a.masteryUnlocked || b.masteryUnlocked,
    name: base.name || other.name,
  }
}

function coalesceBestiaryBySlug(entries: BestiaryEntry[]): Map<string, BestiaryEntry> {
  const m = new Map<string, BestiaryEntry>()
  for (const e of entries) {
    const k = normalizeBestiaryEntrySlug(e)
    const prev = m.get(k)
    m.set(k, prev ? mergeTwoBestiaryEntries(prev, e) : { ...e })
  }
  return m
}

export function mergeBestiaryProgress(
  stored: BestiaryProgress | null | undefined,
  incoming: BestiaryProgress,
): BestiaryProgress {
  const a = coalesceBestiaryBySlug(stored?.entries ?? [])
  const b = coalesceBestiaryBySlug(incoming.entries)
  const keys = new Set([...a.keys(), ...b.keys()])
  const entries: BestiaryEntry[] = []
  for (const k of keys) {
    const pa = a.get(k)
    const pb = b.get(k)
    if (pa && pb) entries.push(mergeTwoBestiaryEntries(pa, pb))
    else if (pa) entries.push({ ...pa })
    else entries.push({ ...pb! })
  }
  return { entries }
}

function pickBetterBosstiary(a: BosstiaryEntry, b: BosstiaryEntry): BosstiaryEntry {
  if (a.step !== b.step) return a.step > b.step ? a : b
  if (a.kills !== b.kills) return a.kills > b.kills ? a : b
  return b
}

function mergeTwoBosstiaryEntries(a: BosstiaryEntry, b: BosstiaryEntry): BosstiaryEntry {
  const base = pickBetterBosstiary(a, b)
  const other = base === a ? b : a
  return {
    ...base,
    name: base.name || other.name,
  }
}

function coalesceBosstiaryBySlug(entries: BosstiaryEntry[]): Map<string, BosstiaryEntry> {
  const m = new Map<string, BosstiaryEntry>()
  for (const e of entries) {
    const k = normalizeBosstiaryEntrySlug(e)
    const prev = m.get(k)
    m.set(k, prev ? mergeTwoBosstiaryEntries(prev, e) : { ...e })
  }
  return m
}

export function mergeBosstiaryProgress(
  stored: BosstiaryProgress | null | undefined,
  incoming: BosstiaryProgress,
): BosstiaryProgress {
  const a = coalesceBosstiaryBySlug(stored?.entries ?? [])
  const b = coalesceBosstiaryBySlug(incoming.entries)
  const keys = new Set([...a.keys(), ...b.keys()])
  const entries: BosstiaryEntry[] = []
  for (const k of keys) {
    const pa = a.get(k)
    const pb = b.get(k)
    if (pa && pb) entries.push(mergeTwoBosstiaryEntries(pa, pb))
    else if (pa) entries.push({ ...pa })
    else entries.push({ ...pb! })
  }
  return { entries }
}
