import { useMemo } from 'react'
import type { BazaarOutfitGender } from '@/lib/bazaar-auctions-query'
import { useDomainRarityMetricMap } from '@/components/domain-rarity-population-provider'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import { effectiveBazaarItemPopulationPctForTint } from '@/lib/bazaarRarityStyle'
import {
  bazaarItemTradeRarityEligible,
  bazaarMountRaritySlug,
  bazaarTradeItemKey,
  outfitFilterCombinedRarityPct,
} from '@tibia-true-face/shared'
import { buildOutfitPickItems } from './bazaar-view-model'

export function useBazaarWikiPicks(
  tierLabel: (tier: number) => string,
  outfitGender: BazaarOutfitGender = 'any',
) {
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

  const outfitRarityMap = useDomainRarityMetricMap('outfit')
  const itemRarityMetricMap = useDomainRarityMetricMap('item')

  const outfitTradeRarityPopulationPct = useMemo(() => {
    if (!outfitRarityMap || !wikiCatalog) return undefined
    const tintGender = outfitGender === 'female' ? 'female' : 'male'
    const out: Record<string, number> = Object.create(null)
    for (const row of outfitPickItems) {
      out[row.slug] = outfitFilterCombinedRarityPct(
        row.slug,
        outfitRarityMap,
        wikiCatalog.outfits,
        tintGender,
      )
    }
    return out
  }, [outfitRarityMap, wikiCatalog, outfitPickItems, outfitGender])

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
        .filter((m) => m.bought !== true)
        .map((m) => {
          const slug = bazaarMountRaritySlug(m)
          return slug ? { slug, name: m.name } : null
        })
        .filter((row): row is { slug: string; name: string } => row != null)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )

  const storeMountPickItems = useMemo(
    () =>
      [...(wikiCatalog?.mounts ?? [])]
        .filter((m) => m.bought === true)
        .map((m) => {
          const slug = bazaarMountRaritySlug(m)
          return slug ? { slug, name: m.name } : null
        })
        .filter((row): row is { slug: string; name: string } => row != null)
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
      if (!bazaarItemTradeRarityEligible(i)) continue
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
