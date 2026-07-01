import { Hono } from 'hono'
import { buildAchievementCompendiumLinkMaps, buildAchievementQuestLinkMaps } from '@tibia-true-face/shared'
import {
  getPublicWikiCatalog,
  getPublicWikiCatalogLite,
  searchWikiPicks,
  wikiItemUpgradeClassByClientId,
  type WikiPickDomain,
} from '@tibia-true-face/tibia-wiki'

export const wikiRoutes = new Hono()

const PICK_DOMAINS = new Set<WikiPickDomain>([
  'achievements',
  'bestiary',
  'bosstiary',
  'quests',
  'mounts',
  'store-mounts',
  'outfits',
  'store-outfits',
  'items',
])

function parseIds(raw: string | undefined): string[] | undefined {
  if (!raw?.trim()) return undefined
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function parseLimit(raw: string | undefined, fallback: number): number {
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 500) : fallback
}

/** Full catalog (includes items). Prefer `/wiki/catalog/lite` for web clients. */
wikiRoutes.get('/wiki/catalog', (c) => {
  const catalog = getPublicWikiCatalog()
  c.header('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return c.json(catalog)
})

/** Catalog without the heavy `items` slice — default for web clients. */
wikiRoutes.get('/wiki/catalog/lite', (c) => {
  const catalog = getPublicWikiCatalogLite()
  c.header('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return c.json(catalog)
})

/** Achievement ↔ outfit/mount compendium link maps for bazaar filter sync. */
wikiRoutes.get('/wiki/compendium-links', (c) => {
  const catalog = getPublicWikiCatalogLite()
  const maps = buildAchievementCompendiumLinkMaps(catalog)
  const questMaps = buildAchievementQuestLinkMaps(catalog)
  c.header('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return c.json({
    outfitFullKeyToAchievementId: Object.fromEntries(maps.outfitFullKeyToAchievementId),
    achievementIdToOutfitFullKeys: Object.fromEntries(maps.achievementIdToOutfitFullKeys),
    mountIdToAchievementId: Object.fromEntries(maps.mountIdToAchievementId),
    achievementIdToMountIds: Object.fromEntries(maps.achievementIdToMountIds),
    achievementIdToQuestSlugs: Object.fromEntries(questMaps.achievementIdToQuestSlugs),
    questSlugToAchievementIds: Object.fromEntries(questMaps.questSlugToAchievementIds),
  })
})

wikiRoutes.get('/wiki/picks/:domain', (c) => {
  const domain = c.req.param('domain') as WikiPickDomain
  if (!PICK_DOMAINS.has(domain)) {
    return c.json({ error: 'invalid_domain' }, 400)
  }
  const q = c.req.query('q')
  const ids = parseIds(c.req.query('ids'))
  const limit = parseLimit(c.req.query('limit'), domain === 'items' ? 80 : 500)
  const tierPrefix = c.req.query('outfit_tier_prefix') ?? 'T'

  const result = searchWikiPicks(domain, {
    q,
    ids,
    limit,
    outfitTierLabel: (tier) => (tier === 0 ? `${tierPrefix}0` : `${tierPrefix}${tier}`),
  })

  c.header('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  if (domain === 'items') {
    return c.json(result)
  }
  return c.json({ items: result })
})

wikiRoutes.get('/wiki/items/upgrade-class', (c) => {
  const ids = parseIds(c.req.query('ids'))
  if (!ids?.length) return c.json({ upgradeClassById: {} })
  c.header('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return c.json({ upgradeClassById: wikiItemUpgradeClassByClientId(ids) })
})
