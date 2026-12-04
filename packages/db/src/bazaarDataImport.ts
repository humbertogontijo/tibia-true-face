/**
 * Import rarity frequency tables from the public tibia-bazaar-data repo.
 * Preferred over rebuilding from local auction joins when that corpus is the source of truth.
 */
import { eq, sql } from 'drizzle-orm'
import { gunzipSync } from 'node:zlib'
import { getPublicWikiCatalog } from '@tibia-true-face/tibia-wiki'
import { resolveAchievementCatalogEntry } from '@tibia-true-face/shared/catalog/achievementCatalogLookup'
import type { RarityCatalogMetric } from '@tibia-true-face/shared'
import { RARITY_CURATED_DOMAINS } from '@tibia-true-face/shared'
import { auctionWorkerState, rarityCatalog } from './schema'
import type { Db } from './rarityCatalog'

export const BAZAAR_DATA_POPULATION_STATE_KEY = 'bazaar_data_population_n'
export const BAZAAR_DATA_MANIFEST_STATE_KEY = 'bazaar_data_manifest_generated_at'

export const DEFAULT_BAZAAR_DATA_RARITY_URL =
  'https://raw.githubusercontent.com/humbertogontijo/tibia-bazaar-data/main/data/stats/rarity.json.gz'

export const DEFAULT_BAZAAR_DATA_MANIFEST_URL =
  'https://raw.githubusercontent.com/humbertogontijo/tibia-bazaar-data/main/data/manifest.json'

type RemoteRarityPayload = {
  population_n: number
  min_auction_end_date?: string | null
  max_auction_end_date?: string | null
  rows: { metric: string; slug: string; holder_count: number; population_pct?: number }[]
}

function isMetric(m: string): m is RarityCatalogMetric {
  return (RARITY_CURATED_DOMAINS as readonly string[]).includes(m)
}

/** Map published achievement name-slugs → Tibia client achievement ids when possible. */
function normalizeSlug(metric: RarityCatalogMetric, slug: string): string {
  if (metric !== 'achievement') return slug
  const wiki = getPublicWikiCatalog()
  const entry = resolveAchievementCatalogEntry(wiki, slug)
  return entry?.achievementId?.trim() || slug
}

export async function fetchBazaarDataRarity(
  url: string = process.env.BAZAAR_DATA_RARITY_URL ?? DEFAULT_BAZAAR_DATA_RARITY_URL,
): Promise<RemoteRarityPayload> {
  const res = await fetch(url, {
    headers: { Accept: 'application/gzip, application/json, */*' },
  })
  if (!res.ok) {
    throw new Error(`bazaar-data rarity fetch failed: ${res.status} ${res.statusText}`)
  }
  const buf = Buffer.from(await res.arrayBuffer())
  const text = url.endsWith('.gz')
    ? gunzipSync(buf).toString('utf8')
    : buf.toString('utf8')
  const parsed = JSON.parse(text) as RemoteRarityPayload
  if (!Array.isArray(parsed.rows) || typeof parsed.population_n !== 'number') {
    throw new Error('bazaar-data rarity payload missing rows/population_n')
  }
  return parsed
}

/**
 * Replace `rarity_catalog` from the public stats warehouse and remember population_n
 * for compare % denominators.
 */
export async function importRarityCatalogFromBazaarData(
  db: Db,
  options?: { rarityUrl?: string },
): Promise<{ populationN: number; rows: number }> {
  const payload = await fetchBazaarDataRarity(options?.rarityUrl)
  const inserts: { metric: string; slug: string; holderCount: number }[] = []
  const seen = new Set<string>()

  for (const row of payload.rows) {
    if (!isMetric(row.metric)) continue
    const slug = normalizeSlug(row.metric, String(row.slug))
    if (!slug) continue
    const key = `${row.metric}\0${slug}`
    if (seen.has(key)) {
      // Merge duplicate mapped slugs by summing holders (name collisions → same id).
      const existing = inserts.find((r) => r.metric === row.metric && r.slug === slug)
      if (existing) existing.holderCount += Number(row.holder_count) || 0
      continue
    }
    seen.add(key)
    inserts.push({
      metric: row.metric,
      slug,
      holderCount: Number(row.holder_count) || 0,
    })
  }

  await db.transaction(async (tx) => {
    await tx.delete(rarityCatalog).where(sql`true`)
    const chunk = 500
    for (let i = 0; i < inserts.length; i += chunk) {
      const slice = inserts.slice(i, i + chunk)
      if (slice.length === 0) continue
      await tx.insert(rarityCatalog).values(slice)
    }
    await tx
      .insert(auctionWorkerState)
      .values({
        key: BAZAAR_DATA_POPULATION_STATE_KEY,
        value: String(payload.population_n),
      })
      .onConflictDoUpdate({
        target: auctionWorkerState.key,
        set: { value: String(payload.population_n) },
      })
  })

  return { populationN: payload.population_n, rows: inserts.length }
}

export async function getBazaarDataPopulationN(db: Db): Promise<number | null> {
  const [row] = await db
    .select({ value: auctionWorkerState.value })
    .from(auctionWorkerState)
    .where(eq(auctionWorkerState.key, BAZAAR_DATA_POPULATION_STATE_KEY))
    .limit(1)
  if (!row?.value) return null
  const n = Number(row.value)
  return Number.isFinite(n) && n > 0 ? n : null
}
