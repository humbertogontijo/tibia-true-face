import { useMemo } from 'react'
import { useDomainRarityMetricMap } from '@/components/domain-rarity-population-provider'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import { effectiveBazaarItemPopulationPctForTint } from '@/lib/bazaarRarityStyle'
import { bazaarTradeItemKey, outfitFilterCombinedRarityPct } from '@tibia-true-face/shared'
import { buildOutfitPickItems } from './bazaar-view-model'

export function useBazaarWikiPicks(tierLabel: (tier: number) => string) {
  const wikiCatalog = useTibiaWikiCatalog()

  const achievementPickItems = useMemo(
    () =>
      [...(wikiCatalog?.achievements ?? [])]
        .map((a) => ({ slug: a.slug, name: a.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )
  const bestiaryPickItems = useMemo(
    () =>
      [...(wikiCatalog?.bestiary ?? [])]
        .map((a) => ({ slug: a.slug, name: a.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )
  const bosstiaryPickItems = useMemo(
    () =>
      [...(wikiCatalog?.bosstiary ?? [])]
        .map((a) => ({ slug: a.slug, name: a.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )

  const outfitPickItems = useMemo(
    () =>
      buildOutfitPickItems(
        wikiCatalog?.outfits.filter((o) => o.bought !== true),
        tierLabel,
      ),
    [wikiCatalog, tierLabel],
  )

  const outfitMaleRarityMap = useDomainRarityMetricMap('outfit_male')
  const outfitFemaleRarityMap = useDomainRarityMetricMap('outfit_female')
  const itemRarityMetricMap = useDomainRarityMetricMap('item')

  const outfitTradeRarityPopulationPct = useMemo(() => {
    if (!outfitMaleRarityMap || !outfitFemaleRarityMap || !wikiCatalog) return undefined
    const out: Record<string, number> = Object.create(null)
    for (const row of outfitPickItems) {
      out[row.slug] = outfitFilterCombinedRarityPct(
        row.slug,
        outfitMaleRarityMap,
        outfitFemaleRarityMap,
        wikiCatalog.outfits,
      )
    }
    return out
  }, [outfitMaleRarityMap, outfitFemaleRarityMap, wikiCatalog, outfitPickItems])

  const storeOutfitPickItems = useMemo(
    () =>
      buildOutfitPickItems(
        wikiCatalog?.outfits.filter((o) => o.bought === true),
        tierLabel,
      ),
    [wikiCatalog, tierLabel],
  )

  const mountPickItems = useMemo(
    () =>
      [...(wikiCatalog?.mounts ?? [])]
        .filter((m) => m.mount_id && m.bought !== true)
        .map((m) => ({ slug: m.mount_id!, name: m.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )

  const storeMountPickItems = useMemo(
    () =>
      [...(wikiCatalog?.mounts ?? [])]
        .filter((m) => m.mount_id && m.bought === true)
        .map((m) => ({ slug: m.mount_id!, name: m.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )

  const questPickItems = useMemo(
    () =>
      [...(wikiCatalog?.quests ?? [])]
        .map((q) => ({ slug: q.slug, name: q.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )

  const featuredItemPickItems = useMemo(() => {
    const rows = wikiCatalog?.items ?? []
    const seen = new Set<string>()
    const out: { slug: string; name: string }[] = []
    for (const i of rows) {
      const id = bazaarTradeItemKey(i)
      if (!id || seen.has(id)) continue
      seen.add(id)
      out.push({ slug: id, name: i.name })
    }
    return out.sort((a, b) => a.name.localeCompare(b.name))
  }, [wikiCatalog])

  const itemTradeRarityPopulationPct = useMemo(() => {
    if (!itemRarityMetricMap || !wikiCatalog) return undefined
    const out: Record<string, number> = Object.create(null)
    for (const i of wikiCatalog.items) {
      const k = bazaarTradeItemKey(i)
      if (!k) continue
      const raw = itemRarityMetricMap[k] ?? 0
      out[k] = effectiveBazaarItemPopulationPctForTint(raw, i.levelrequired)
    }
    return out
  }, [itemRarityMetricMap, wikiCatalog])

  return {
    wikiCatalog,
    achievementPickItems,
    bestiaryPickItems,
    bosstiaryPickItems,
    outfitPickItems,
    storeOutfitPickItems,
    outfitTradeRarityPopulationPct,
    mountPickItems,
    storeMountPickItems,
    questPickItems,
    featuredItemPickItems,
    itemTradeRarityPopulationPct,
  }
}
