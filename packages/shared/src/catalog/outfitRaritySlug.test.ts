import { describe, expect, test } from 'bun:test'
import type { OutfitCatalogEntry } from './wikiCatalogTypes'
import {
  auctionOutfitDbTypesForTierFilter,
  buildOutfitTierHolderMapFromAuctionRawCounts,
  outfitFilterCombinedRarityPct,
  parseOutfitRaritySlug,
  splitRawOutfitHolderCountsBySex,
} from './outfitRaritySlug'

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

describe('outfitFilterCombinedRarityPct', () => {
  test('averages male and female line for combined slug', () => {
    const male = { '430:0': 10 }
    const female = { '431:0': 2 }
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
    expect(outfitFilterCombinedRarityPct('430|431:0', male, female, wiki)).toBe(6)
  })
})
