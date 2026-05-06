/**
 * Outfit rarity slugs in `rarity_catalog` metric **`outfit`** (two shapes):
 *
 * 1. **Filter tier** — `primaryMaleLookId:tier` (used by bazaar filters + picker tint). `primaryMaleLookId`
 *    is TibiaWiki `male_id` when present, else `female_id`. Holders are **unified** (male or female look id)
 *    matching the tier’s type set:
 *    - tier **0** → DB types `0`–`3` (any unlock)
 *    - tier **1** → `1` and `3`
 *    - tier **2** → `2` and `3`
 *    - tier **3** → `3` only
 *
 * 2. **Exact addon** — `primaryMaleLookId.e.rawType` with `rawType` in `0`–`3` (Tibia `auction_outfits.type`
 *    only). Used for **listing / character profile** `% of all characters` so a row with addon state 2 does
 *    not count everyone who also has both addons (tier 2).
 *
 * Population % is always `100 * distinct_holders / totalCharacters` (one **character** = one unit; do **not**
 * multiply the denominator by 4).
 *
 * **Mage / Summoner tint:** bazaar picker can swap Mage vs Summoner on female; **tier** keys `130:*`/`133:*`;
 * **exact** keys `130.e.*`/`133.e.*` the same way.
 *
 * Bazaar **filter** row keys stay `male_id|female_id:tier` when both exist (filter tier, not raw-only).
 */

import type { OutfitCatalogEntry } from './wikiCatalogTypes'

/** Base Mage outfit primary (male) look type — paired with female id in wiki. */
export const OUTFIT_RARITY_MAGE_PRIMARY_ID = '130'

/** Base Summoner outfit primary (male) look type — paired with female id in wiki. */
export const OUTFIT_RARITY_SUMMONER_PRIMARY_ID = '133'

export function outfitRarityPrimaryLookIdForRow(
  o: Pick<OutfitCatalogEntry, 'male_id' | 'female_id'>,
): string | null {
  const m = o.male_id?.trim()
  if (m) return m
  return o.female_id?.trim() || null
}

export function outfitRarityAllLookIdsForRow(
  o: Pick<OutfitCatalogEntry, 'male_id' | 'female_id'>,
): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of [o.male_id, o.female_id]) {
    const id = raw?.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

/** Collapse leading zeros on numeric look ids so `0141` matches wiki `141`. */
export function normalizeOutfitLookTypeIdForWikiMatch(raw: string): string {
  const t = raw.trim()
  if (!t) return t
  if (/^\d+$/u.test(t)) {
    const n = Number(t)
    return Number.isFinite(n) && n > 0 ? String(Math.trunc(n)) : t
  }
  return t
}

export function outfitRarityWikiRowForLookTypeId(
  lookTypeId: string,
  wikiOutfits: readonly OutfitCatalogEntry[],
): OutfitCatalogEntry | undefined {
  const id = normalizeOutfitLookTypeIdForWikiMatch(lookTypeId)
  return wikiOutfits.find((w) => {
    const m = normalizeOutfitLookTypeIdForWikiMatch(w.male_id ?? '')
    const f = normalizeOutfitLookTypeIdForWikiMatch(w.female_id ?? '')
    return (m && m === id) || (f && f === id)
  })
}

/**
 * Map any auction/Wiki look key to the canonical `rarity_catalog` slug (`primary:tier`).
 */
export function outfitRarityCatalogSlugFromAnyLookKey(
  displayKey: string,
  wikiOutfits: readonly OutfitCatalogEntry[],
): string | null {
  const p = parseOutfitRaritySlug(displayKey)
  if (!p) return null
  const { tier } = p
  if (p.lookTypeIds.length === 1) {
    const row = outfitRarityWikiRowForLookTypeId(p.lookTypeIds[0], wikiOutfits)
    if (!row) return null
    const primary = outfitRarityPrimaryLookIdForRow(row)
    if (!primary) return null
    return `${primary}:${tier}`
  }
  const want = new Set(p.lookTypeIds)
  const row = wikiOutfits.find((o) => {
    const m = o.male_id?.trim()
    const f = o.female_id?.trim()
    if (!m || !f) return false
    return want.has(m) && want.has(f) && want.size === 2
  })
  if (!row) return null
  const primary = outfitRarityPrimaryLookIdForRow(row)
  if (!primary) return null
  return `${primary}:${tier}`
}

export function expandOutfitRarityQueryKeys(
  keys: readonly string[],
  wikiOutfits: readonly OutfitCatalogEntry[],
): string[] {
  const out = new Set<string>()
  for (const k of keys) {
    if (!k) continue
    const ck = outfitRarityExactCatalogSlugFromLookKey(k, wikiOutfits)
    if (ck) out.add(ck)
  }
  return [...out]
}

const OUTFIT_EXACT_SLUG_RE = /^(.+)\.e\.([0-3])$/

/** Parse catalog slug `primary.e.rawType` (`rawType` = Tibia addon `type` 0–3). */
export function parseOutfitExactAddonCatalogSlug(
  slug: string,
): { primary: string; rawAddon: number } | null {
  const m = slug.trim().match(OUTFIT_EXACT_SLUG_RE)
  if (!m) return null
  return { primary: m[1], rawAddon: Number(m[2]) }
}

/**
 * Canonical **exact-addon** slug for listing `lookTypeId:rawType` (same shape as `auction_outfits`).
 */
export function outfitRarityExactCatalogSlugFromLookKey(
  displayKey: string,
  wikiOutfits: readonly OutfitCatalogEntry[],
): string | null {
  const p = parseOutfitRaritySlug(displayKey)
  if (!p) return null
  const rawAddon = p.tier
  if (
    !Number.isInteger(rawAddon) ||
    rawAddon < 0 ||
    rawAddon > 3
  ) {
    return null
  }
  if (p.lookTypeIds.length === 1) {
    const row = outfitRarityWikiRowForLookTypeId(p.lookTypeIds[0], wikiOutfits)
    if (!row) return null
    const primary = outfitRarityPrimaryLookIdForRow(row)
    if (!primary) return null
    return `${primary}.e.${rawAddon}`
  }
  const want = new Set(p.lookTypeIds)
  const row = wikiOutfits.find((o) => {
    const m = o.male_id?.trim()
    const f = o.female_id?.trim()
    if (!m || !f) return false
    return want.has(m) && want.has(f) && want.size === 2
  })
  if (!row) return null
  const primary = outfitRarityPrimaryLookIdForRow(row)
  if (!primary) return null
  return `${primary}.e.${rawAddon}`
}

/**
 * DB pairs for **`primary.e.rawType`** slugs: union across wiki look ids, **single** `type` each.
 */
export function outfitRarityUnionDbPairsForExactAddonSlug(
  slug: string,
  wikiOutfits: readonly OutfitCatalogEntry[],
): { lookTypeId: string; type: number }[] {
  const p = parseOutfitExactAddonCatalogSlug(slug)
  if (!p) return []
  const row = outfitRarityWikiRowForLookTypeId(p.primary, wikiOutfits)
  if (!row) return []
  const lookIds = outfitRarityAllLookIdsForRow(row)
  return lookIds.map((lookTypeId) => ({ lookTypeId, type: p.rawAddon }))
}

/**
 * `(look_type_id, type)` pairs for SQL: character counts as holding the outfit filter if **any** pair
 * matches a row in `auction_outfits` (union across male/female look ids for that wiki outfit row).
 */
export function outfitRarityUnionDbPairsForFilterKey(
  filterKey: string,
  wikiOutfits: readonly OutfitCatalogEntry[],
): { lookTypeId: string; type: number }[] {
  const p = parseOutfitRaritySlug(filterKey)
  if (!p) return []
  const tier = p.tier
  const types = auctionOutfitDbTypesForTierFilter(tier)
  const row =
    p.lookTypeIds.length === 1
      ? outfitRarityWikiRowForLookTypeId(p.lookTypeIds[0], wikiOutfits)
      : wikiOutfits.find((o) => {
          const m = o.male_id?.trim()
          const f = o.female_id?.trim()
          if (!m || !f) return false
          const want = new Set(p.lookTypeIds)
          return want.has(m) && want.has(f) && want.size === 2
        })
  const lookIds: string[] =
    row != null
      ? outfitRarityAllLookIdsForRow(row)
      : p.lookTypeIds.length === 1
        ? [p.lookTypeIds[0]]
        : [...p.lookTypeIds]
  const out: { lookTypeId: string; type: number }[] = []
  const seen = new Set<string>()
  for (const id of lookIds) {
    for (const t of types) {
      const pk = `${id}\0${t}`
      if (seen.has(pk)) continue
      seen.add(pk)
      out.push({ lookTypeId: id, type: t })
    }
  }
  return out
}

/**
 * `(look_type_id, type)` pairs for any outfit `rarity_catalog` slug: exact-addon `primary.e.raw` or
 * filter-tier `lookKey:tier` / `male|female:tier`.
 */
export function outfitRarityUnionDbPairsForCatalogSlug(
  slug: string,
  wikiOutfits: readonly OutfitCatalogEntry[],
): { lookTypeId: string; type: number }[] {
  return parseOutfitExactAddonCatalogSlug(slug)
    ? outfitRarityUnionDbPairsForExactAddonSlug(slug, wikiOutfits)
    : outfitRarityUnionDbPairsForFilterKey(slug, wikiOutfits)
}

/**
 * Which primary male look id’s population % to use for **tint** (female: swap only Mage vs Summoner).
 */
export function outfitRarityTintPrimaryMaleLookId(
  primaryMaleLookId: string,
  tintGender: 'male' | 'female',
): string {
  if (tintGender !== 'female') return primaryMaleLookId
  if (primaryMaleLookId === OUTFIT_RARITY_MAGE_PRIMARY_ID) return OUTFIT_RARITY_SUMMONER_PRIMARY_ID
  if (primaryMaleLookId === OUTFIT_RARITY_SUMMONER_PRIMARY_ID) return OUTFIT_RARITY_MAGE_PRIMARY_ID
  return primaryMaleLookId
}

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
 * Split `auction_outfits`-style counts (`lookTypeId:tier` → holders) into male vs female maps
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

/** Distinct canonical `primary:tier` keys for metric `outfit` (trade rows only). */
export function wikiTradeOutfitRaritySlugs(outfits: readonly OutfitCatalogEntry[]): string[] {
  const seen = new Set<string>()
  const rows: string[] = []
  for (const o of outfits) {
    if (o.bought === true) continue
    const primary = outfitRarityPrimaryLookIdForRow(o)
    if (!primary) continue
    for (let tier = 0; tier <= 3; tier++) {
      const slug = `${primary}:${tier}`
      if (seen.has(slug)) continue
      seen.add(slug)
      rows.push(slug)
    }
  }
  return rows
}

/** Exact-addon slugs `primary.e.0` … `primary.e.3` for trade wiki rows (listing / profile %). */
export function wikiTradeOutfitExactAddonRaritySlugs(
  outfits: readonly OutfitCatalogEntry[],
): string[] {
  const seen = new Set<string>()
  const rows: string[] = []
  for (const o of outfits) {
    if (o.bought === true) continue
    const primary = outfitRarityPrimaryLookIdForRow(o)
    if (!primary) continue
    for (let raw = 0; raw <= 3; raw++) {
      const slug = `${primary}.e.${raw}`
      if (seen.has(slug)) continue
      seen.add(slug)
      rows.push(slug)
    }
  }
  return rows
}

/**
 * Population % used for bazaar outfit picker tint. Uses canonical male-key data in `outfitPcts`;
 * `tintGender === 'female'` swaps Mage vs Summoner only.
 */
export function outfitFilterCombinedRarityPct(
  combinedSlug: string,
  outfitPcts: Readonly<Record<string, number>>,
  wikiOutfits: readonly OutfitCatalogEntry[],
  tintGender: 'male' | 'female' = 'male',
): number {
  const p = parseOutfitRaritySlug(combinedSlug)
  if (!p) return 0
  const tier = p.tier
  const row =
    p.lookTypeIds.length === 1
      ? outfitRarityWikiRowForLookTypeId(p.lookTypeIds[0], wikiOutfits)
      : wikiOutfits.find((o) => {
          const m = o.male_id?.trim()
          const f = o.female_id?.trim()
          if (!m || !f) return false
          const want = new Set(p.lookTypeIds)
          return want.has(m) && want.has(f) && want.size === 2
        })
  if (!row) return 0
  const primary = outfitRarityPrimaryLookIdForRow(row)
  if (!primary) return 0
  const tintPrimary = outfitRarityTintPrimaryMaleLookId(primary, tintGender)
  return outfitPcts[`${tintPrimary}:${tier}`] ?? 0
}

/**
 * Trade outfits whose combined tier-0 population % is at most {@link maxPopulationPct}.
 * Uses unified male-key data (no Mage/Summoner tint swap).
 */
export function tradeWikiOutfitsAtMostCombinedTier0Pct(
  outfits: readonly OutfitCatalogEntry[],
  outfitPcts: Readonly<Record<string, number>>,
  maxPopulationPct: number,
): { maleId: string | null; femaleId: string | null }[] {
  const out: { maleId: string | null; femaleId: string | null }[] = []
  for (const o of outfits) {
    if (o.bought === true) continue
    const key = canonicalLookKeyFromOutfitRow(o)
    if (!key) continue
    const pct = outfitFilterCombinedRarityPct(`${key}:0`, outfitPcts, outfits, 'male')
    if (pct <= maxPopulationPct) {
      out.push({
        maleId: o.male_id?.trim() || null,
        femaleId: o.female_id?.trim() || null,
      })
    }
  }
  return out
}
