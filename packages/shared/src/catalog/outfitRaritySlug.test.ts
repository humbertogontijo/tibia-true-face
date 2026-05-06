import { describe, expect, test } from 'bun:test'
import type { OutfitCatalogEntry } from './wikiCatalogTypes'
import {
  auctionOutfitDbTypesForTierFilter,
  buildOutfitTierHolderMapFromAuctionRawCounts,
  expandOutfitRarityQueryKeys,
  normalizeOutfitLookTypeIdForWikiMatch,
  outfitFilterCombinedRarityPct,
  outfitRarityExactCatalogSlugFromLookKey,
  outfitRarityUnionDbPairsForCatalogSlug,
  outfitRarityUnionDbPairsForExactAddonSlug,
  outfitRarityUnionDbPairsForFilterKey,
  outfitRarityWikiRowForLookTypeId,
  parseOutfitExactAddonCatalogSlug,
  parseOutfitRaritySlug,
  splitRawOutfitHolderCountsBySex,
} from './outfitRaritySlug'

const mageSummonerWiki: OutfitCatalogEntry[] = [
  {
    name: 'Mage',
    male_id: '130',
    female_id: '138',
    primarytype: null,
    premium: null,
    achievement: null,
    bought: null,
  },
  {
    name: 'Summoner',
    male_id: '133',
    female_id: '141',
    primarytype: null,
    premium: null,
    achievement: null,
    bought: null,
  },
]

describe('auctionOutfitDbTypesForTierFilter', () => {
  test('tier 0 is any addon state; tier 1–3 follow addon implications', () => {
    expect(auctionOutfitDbTypesForTierFilter(0)).toEqual([0, 1, 2, 3])
    expect(auctionOutfitDbTypesForTierFilter(1)).toEqual([1, 3])
    expect(auctionOutfitDbTypesForTierFilter(2)).toEqual([2, 3])
    expect(auctionOutfitDbTypesForTierFilter(3)).toEqual([3])
  })
})

describe('buildOutfitTierHolderMapFromAuctionRawCounts', () => {
  test('tier 0 sums all types; tier 1 sums type 1 and 3', () => {
    const raw = new Map<string, number>([
      ['430:1', 2],
      ['430:3', 5],
      ['430:0', 10],
    ])
    const m = buildOutfitTierHolderMapFromAuctionRawCounts(raw)
    expect(m.get('430:0')).toBe(17)
    expect(m.get('430:1')).toBe(7)
    expect(m.get('430:3')).toBe(5)
  })
})

describe('normalizeOutfitLookTypeIdForWikiMatch', () => {
  test('strips leading zeros on all-digit ids', () => {
    expect(normalizeOutfitLookTypeIdForWikiMatch('0141')).toBe('141')
    expect(normalizeOutfitLookTypeIdForWikiMatch('141')).toBe('141')
  })
})

describe('outfitRarityWikiRowForLookTypeId', () => {
  test('matches wiki female_id when input has leading zeros', () => {
    const row = outfitRarityWikiRowForLookTypeId('0141', mageSummonerWiki)
    expect(row?.name).toBe('Summoner')
  })
})

describe('outfitRarityExactCatalogSlugFromLookKey', () => {
  test('resolves leading-zero listing key to exact slug', () => {
    expect(outfitRarityExactCatalogSlugFromLookKey('0141:2', mageSummonerWiki)).toBe(
      '133.e.2',
    )
  })
})

describe('parseOutfitRaritySlug', () => {
  test('single look type', () => {
    expect(parseOutfitRaritySlug('128:0')).toEqual({
      lookTypeIds: ['128'],
      tier: 0,
    })
  })

  test('male|female look key', () => {
    expect(parseOutfitRaritySlug('430|431:2')).toEqual({
      lookTypeIds: ['430', '431'],
      tier: 2,
    })
  })
})

describe('splitRawOutfitHolderCountsBySex', () => {
  test('splits male vs female look types', () => {
    const raw = new Map<string, number>([
      ['430:0', 5],
      ['431:0', 3],
    ])
    const wiki = [{ male_id: '430', female_id: '431' }]
    const { male, female } = splitRawOutfitHolderCountsBySex(raw, wiki)
    expect(male.get('430:0')).toBe(5)
    expect(female.get('431:0')).toBe(3)
    expect(female.has('430:0')).toBe(false)
  })
})

describe('outfitRarityUnionDbPairsForCatalogSlug', () => {
  test('dispatches exact-addon slugs', () => {
    expect(outfitRarityUnionDbPairsForCatalogSlug('130.e.2', mageSummonerWiki)).toEqual([
      { lookTypeId: '130', type: 2 },
      { lookTypeId: '138', type: 2 },
    ])
  })

  test('dispatches filter-tier slugs', () => {
    const pairs = outfitRarityUnionDbPairsForCatalogSlug('130:0', mageSummonerWiki)
    const keys = new Set(pairs.map((p) => `${p.lookTypeId}:${p.type}`))
    expect(keys.has('130:0')).toBe(true)
    expect(keys.has('138:0')).toBe(true)
  })
})

describe('outfitRarityUnionDbPairsForExactAddonSlug', () => {
  test('uses single addon type per look id', () => {
    const pairs = outfitRarityUnionDbPairsForExactAddonSlug('130.e.2', mageSummonerWiki)
    expect(pairs).toEqual([
      { lookTypeId: '130', type: 2 },
      { lookTypeId: '138', type: 2 },
    ])
  })
})

describe('outfitRarityUnionDbPairsForFilterKey', () => {
  test('unions male and female look ids for tier filter', () => {
    const pairs = outfitRarityUnionDbPairsForFilterKey('130:0', mageSummonerWiki)
    const keys = new Set(pairs.map((p) => `${p.lookTypeId}:${p.type}`))
    expect(keys.has('130:0')).toBe(true)
    expect(keys.has('138:0')).toBe(true)
    expect(keys.has('130:3')).toBe(true)
    expect(keys.has('138:3')).toBe(true)
  })

  test('tier 2 includes raw types 2 and 3', () => {
    const pairs = outfitRarityUnionDbPairsForFilterKey('130:2', mageSummonerWiki)
    const typeSet = new Set(pairs.map((p) => `${p.lookTypeId}:${p.type}`))
    expect(typeSet.has('130:2')).toBe(true)
    expect(typeSet.has('130:3')).toBe(true)
    expect(typeSet.has('138:2')).toBe(true)
    expect(typeSet.has('138:3')).toBe(true)
  })
})

describe('expandOutfitRarityQueryKeys', () => {
  test('maps listing look+raw type to exact-addon catalog slugs', () => {
    const keys = expandOutfitRarityQueryKeys(['138:0', '130:1'], mageSummonerWiki)
    expect(keys.sort()).toEqual(['130.e.0', '130.e.1'].sort())
  })
})

describe('parseOutfitExactAddonCatalogSlug', () => {
  test('parses primary.e.raw', () => {
    expect(parseOutfitExactAddonCatalogSlug('130.e.2')).toEqual({
      primary: '130',
      rawAddon: 2,
    })
    expect(parseOutfitExactAddonCatalogSlug('430:2')).toBeNull()
  })
})

describe('outfitFilterCombinedRarityPct', () => {
  test('combined slug reads unified male-key population', () => {
    const outfit = { '430:0': 8 }
    const wiki: OutfitCatalogEntry[] = [
      {
        name: 'Test',
        male_id: '430',
        female_id: '431',
        primarytype: null,
        premium: null,
        achievement: null,
        bought: null,
      },
    ]
    expect(outfitFilterCombinedRarityPct('430|431:0', outfit, wiki)).toBe(8)
  })

  test('female tint swaps Mage vs Summoner lookup only', () => {
    const outfit: Record<string, number> = {
      '130:0': 10,
      '133:0': 20,
    }
    expect(
      outfitFilterCombinedRarityPct('130|138:0', outfit, mageSummonerWiki, 'male'),
    ).toBe(10)
    expect(
      outfitFilterCombinedRarityPct('130|138:0', outfit, mageSummonerWiki, 'female'),
    ).toBe(20)
    expect(
      outfitFilterCombinedRarityPct('133|141:0', outfit, mageSummonerWiki, 'female'),
    ).toBe(10)
  })
})
