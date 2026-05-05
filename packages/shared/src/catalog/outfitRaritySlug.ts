/**
 * Outfit rarity uses **per–look-type** slugs `lookTypeId:tier` (auction data is per look type).
 * TibiaWiki maps each look type to **male** or **female** presentation; rarities are stored as
 * `outfit_male` and `outfit_female` in `rarity_catalog`.
 *
 * Bazaar **filters** still use combined slugs `male_id|female_id:tier` for one row per outfit.
 *
 * **Addon `type` (bazaar / client):** `0` base, `1` first addon only, `2` second only, `3` both.
 * Type `3` implies both addons (`1` and `2`). Types `1`, `2`, and `3` all imply the base (`0`).
 * Filter tier **0** means “has this look (any addon state)” → DB types `0`–`3`; tier **1** → `1` and `3`;
 * tier **2** → `2` and `3`; tier **3** → `3` only.
 */

import type { OutfitCatalogEntry } from './wikiCatalogTypes'

/**
 * Raw `auction_outfits.type` values that satisfy a **filter tier** slug segment (0–3).
 * @see module comment for Tibia addon semantics.
 */
export function auctionOutfitDbTypesForTierFilter(tier: number): number[] {
  if (tier === 0) return [0, 1, 2, 3]
  if (tier === 1) return [1, 3]
  if (tier === 2) return [2, 3]
  if (tier === 3) return [3]
  return [tier]
}

/**
 * From counts keyed by actual DB `lookTypeId:type` (type 0–3), build holder counts for each
 * **filter** slug `lookTypeId:tier` (tier meaning “at least this addon set” per Tibia rules).
 */
export function buildOutfitTierHolderMapFromAuctionRawCounts(
  rawActualType: Map<string, number>,
): Map<string, number> {
  const ids = new Set<string>()
  for (const k of rawActualType.keys()) {
    const lastColon = k.lastIndexOf(':')
    if (lastColon > 0) ids.add(k.slice(0, lastColon))
  }
  const out = new Map<string, number>()
  for (const lookTypeId of ids) {
    for (let tier = 0; tier <= 3; tier++) {
      const types = auctionOutfitDbTypesForTierFilter(tier)
      let n = 0
      for (const t of types) {
        n += rawActualType.get(`${lookTypeId}:${t}`) ?? 0
      }
      out.set(`${lookTypeId}:${tier}`, n)
    }
  }
  return out
}

/** Same ordering as bazaar / wiki combined key generation. */
export function canonicalLookKeyFromOutfitRow(o: {
  male_id: string | null
  female_id: string | null
}): string | null {
  const baseIds = [
    ...new Set([o.male_id, o.female_id].filter((x): x is string => Boolean(x))),
  ].sort((a, b) => {
    const na = Number(a)
    const nb = Number(b)
    if (
      Number.isFinite(na) &&
      Number.isFinite(nb) &&
      String(na) === a &&
      String(nb) === b
    ) {
      return na - nb
    }
    return a.localeCompare(b)
  })
  if (baseIds.length === 0) return null
  return baseIds.join('|')
}

/**
 * Parse slug `lookKey:tier` where `lookKey` may contain `|` (e.g. `430|431:0`).
 * Tier is the segment after the **last** `:`.
 */
export function parseOutfitRaritySlug(slug: string): {
  lookTypeIds: string[]
  tier: number
} | null {
  const lastColon = slug.lastIndexOf(':')
  if (lastColon <= 0) return null
  const tier = Number(slug.slice(lastColon + 1))
  if (!Number.isFinite(tier)) return null
  const lookPart = slug.slice(0, lastColon)
  if (!lookPart) return null
  const lookTypeIds = lookPart.includes('|')
    ? lookPart.split('|').filter(Boolean)
    : [lookPart]
  return { lookTypeIds, tier }
}

/** Wiki: which sex each client `look_type_id` belongs to (or both when male_id === female_id). */
export type LookTypeWikiSex = 'male' | 'female' | 'both'

export function lookTypeIdSexFromWikiOutfits(
  outfits: readonly Pick<OutfitCatalogEntry, 'male_id' | 'female_id'>[],
): Map<string, LookTypeWikiSex> {
  const out = new Map<string, LookTypeWikiSex>()
  for (const o of outfits) {
    const male = o.male_id?.trim() || null
    const female = o.female_id?.trim() || null
    if (male && female && male === female) {
      out.set(male, 'both')
    } else {
      if (male) out.set(male, 'male')
      if (female) out.set(female, 'female')
    }
  }
  return out
}

/**
 * Split `auction_outfits`-style counts (`lookTypeId:tier` → holders) into male vs female metrics
 * using TibiaWiki ids. Rows whose look type is missing from the wiki are **dropped** (until wiki sync).
 */
export function splitRawOutfitHolderCountsBySex(
  rawIdTierToCount: Map<string, number>,
  wikiOutfits: readonly Pick<OutfitCatalogEntry, 'male_id' | 'female_id'>[],
): { male: Map<string, number>; female: Map<string, number> } {
  const idSex = lookTypeIdSexFromWikiOutfits(wikiOutfits)
  const male = new Map<string, number>()
  const female = new Map<string, number>()
  for (const [key, n] of rawIdTierToCount) {
    const lastColon = key.lastIndexOf(':')
    if (lastColon <= 0) continue
    const lookTypeId = key.slice(0, lastColon)
    const sex = idSex.get(lookTypeId)
    if (sex === 'male') male.set(key, n)
    else if (sex === 'female') female.set(key, n)
    else if (sex === 'both') {
      male.set(key, n)
      female.set(key, n)
    }
  }
  return { male, female }
}

/** Wiki keys for `outfit_male` / `outfit_female` rarity merge (trade outfits only when `bought === true` skipped by caller). */
export function wikiOutfitSexRaritySlugs(
  outfits: readonly OutfitCatalogEntry[],
  sex: 'male' | 'female',
): string[] {
  const seen = new Set<string>()
  const rows: string[] = []
  for (const o of outfits) {
    const id = sex === 'male' ? o.male_id?.trim() : o.female_id?.trim()
    if (!id) continue
    for (let tier = 0; tier <= 3; tier++) {
      const slug = `${id}:${tier}`
      if (seen.has(slug)) continue
      seen.add(slug)
      rows.push(slug)
    }
  }
  return rows
}

/**
 * Rarity % tint for **combined** bazaar outfit filter slug: average of male- and female-line
 * population % from the matching wiki row.
 */
export function outfitFilterCombinedRarityPct(
  combinedSlug: string,
  malePcts: Readonly<Record<string, number>>,
  femalePcts: Readonly<Record<string, number>>,
  wikiOutfits: readonly OutfitCatalogEntry[],
): number {
  const p = parseOutfitRaritySlug(combinedSlug)
  if (!p) return 0
  const tier = p.tier
  if (p.lookTypeIds.length === 1) {
    const k = `${p.lookTypeIds[0]}:${tier}`
    return Math.max(malePcts[k] ?? 0, femalePcts[k] ?? 0)
  }
  const want = new Set(p.lookTypeIds)
  const row = wikiOutfits.find((o) => {
    const m = o.male_id?.trim()
    const f = o.female_id?.trim()
    if (!m || !f) return false
    return want.has(m) && want.has(f) && want.size === 2
  })
  if (!row?.male_id?.trim() || !row?.female_id?.trim()) return 0
  const mk = `${row.male_id.trim()}:${tier}`
  const fk = `${row.female_id.trim()}:${tier}`
  const mPct = malePcts[mk] ?? 0
  const fPct = femalePcts[fk] ?? 0
  return (mPct + fPct) / 2
}

/**
 * Trade (non-store) wiki outfits whose combined tier **0** population % is at most {@link maxPopulationPct}.
 * Used to filter bazaar auctions by “at least N rare outfits” using the same combined % as outfit picker tinting.
 */
export function tradeWikiOutfitsAtMostCombinedTier0Pct(
  outfits: readonly OutfitCatalogEntry[],
  malePcts: Readonly<Record<string, number>>,
  femalePcts: Readonly<Record<string, number>>,
  maxPopulationPct: number,
): { maleId: string | null; femaleId: string | null }[] {
  const out: { maleId: string | null; femaleId: string | null }[] = []
  for (const o of outfits) {
    if (o.bought === true) continue
    const key = canonicalLookKeyFromOutfitRow(o)
    if (!key) continue
    const pct = outfitFilterCombinedRarityPct(
      `${key}:0`,
      malePcts,
      femalePcts,
      outfits,
    )
    if (pct <= maxPopulationPct) {
      out.push({
        maleId: o.male_id?.trim() || null,
        femaleId: o.female_id?.trim() || null,
      })
    }
  }
  return out
}
