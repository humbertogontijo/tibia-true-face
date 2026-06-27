import { useMemo } from 'react'
import type { BazaarOutfitGender } from '@/lib/bazaar-auctions-query'
import { useDomainRarityMetricMap } from '@/components/domain-rarity-population-provider'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import {
  bazaarMountRaritySlug,
  outfitFilterCombinedRarityPct,
} from '@tibia-true-face/shared'
import { buildOutfitPickItems } from './bazaar-view-model'

export function useBazaarWikiPicks(
  tierLabel: (tier: number) => string,
  outfitGender: BazaarOutfitGender = 'any',
  enabled = true,
) {
  const wikiCatalog = useTibiaWikiCatalog({ enabled })

  const achievementPickItems = useMemo(
    () =>
      [...(wikiCatalog?.achievements ?? [])]
        .map((a) => {
          const id = a.achievementId?.trim()
          return id ? { id, name: a.name } : null
        })
        .filter((row): row is { id: string; name: string } => row != null)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )
  const bestiaryPickItems = useMemo(
    () =>
      [...(wikiCatalog?.bestiary ?? [])]
        .map((a) => ({ id: a.slug, name: a.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )
  const bosstiaryPickItems = useMemo(
    () =>
      [...(wikiCatalog?.bosstiary ?? [])]
        .map((a) => ({ id: a.slug, name: a.name }))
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

  const outfitRarityMap = useDomainRarityMetricMap(enabled ? 'outfit' : undefined)

  const outfitTradeRarityPopulationPct = useMemo(() => {
    if (!outfitRarityMap || !wikiCatalog) return undefined
    const tintGender = outfitGender === 'female' ? 'female' : 'male'
    const out: Record<string, number> = Object.create(null)
    for (const row of outfitPickItems) {
      out[row.id] = outfitFilterCombinedRarityPct(
        row.id,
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
          const id = bazaarMountRaritySlug(m)
          return id ? { id, name: m.name } : null
        })
        .filter((row): row is { id: string; name: string } => row != null)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )

  const storeMountPickItems = useMemo(
    () =>
      [...(wikiCatalog?.mounts ?? [])]
        .filter((m) => m.bought === true)
        .map((m) => {
          const id = bazaarMountRaritySlug(m)
          return id ? { id, name: m.name } : null
        })
        .filter((row): row is { id: string; name: string } => row != null)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )

  const questPickItems = useMemo(
    () =>
      [...(wikiCatalog?.quests ?? [])]
        .map((q) => ({ id: q.slug, name: q.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [wikiCatalog],
  )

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
  }
}
