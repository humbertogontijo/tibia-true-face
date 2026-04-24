import { describe, expect, test } from 'bun:test'
import {
  BAZAAR_AUCTION_SORT_LEGACY,
  BAZAAR_AUCTION_SORT_VALUES,
  BAZAAR_SLUG_FILTER_LIMIT,
  parseBazaarKeyFilterList,
  parseBazaarSlugFilterList,
  parseRarityCuratedFilterList,
  serializeBazaarSlugList,
  serializeRarityCuratedList,
} from './bazaarListQuery'

const sortValueSet = new Set<string>(BAZAAR_AUCTION_SORT_VALUES)

describe('BAZAAR_AUCTION_SORT_LEGACY', () => {
  test('maps legacy sort tokens to valid column-style values', () => {
    for (const target of Object.values(BAZAAR_AUCTION_SORT_LEGACY) as string[]) {
      expect(sortValueSet.has(target)).toBe(true)
    }
    expect(BAZAAR_AUCTION_SORT_LEGACY.bid_desc).toBe('bid_value_desc')
    expect(BAZAAR_AUCTION_SORT_LEGACY.name_asc).toBe('character_name_asc')
    expect(BAZAAR_AUCTION_SORT_LEGACY.updated_desc).toBe('updated_at_desc')
  })
})

describe('parseBazaarSlugFilterList', () => {
  test('dedupes, sorts, caps', () => {
    expect(parseBazaarSlugFilterList('b,a,a')).toEqual(['a', 'b'])
    const many = Array.from({ length: 30 }, (_, i) => `s${i}`).join(',')
    expect(parseBazaarSlugFilterList(many).length).toBe(BAZAAR_SLUG_FILTER_LIMIT)
  })

  test('decodeUri parses percent-encoding in each segment', () => {
    expect(parseBazaarSlugFilterList('a%2Db', { decodeUri: true })).toEqual(['a-b'])
  })

  test('without decodeUri keeps slug tokens', () => {
    expect(parseBazaarSlugFilterList('Foo-Bar')).toEqual(['foo-bar'])
  })
})

describe('serializeBazaarSlugList', () => {
  test('round-trips with parse (no decode)', () => {
    const slugs = ['Z', 'a', 'a']
    const s = serializeBazaarSlugList(slugs)
    expect(parseBazaarSlugFilterList(s)).toEqual(['a', 'z'])
  })
})

describe('parseBazaarKeyFilterList', () => {
  test('preserves case and sorts', () => {
    expect(parseBazaarKeyFilterList('Foo Bar, baz')).toEqual(['baz', 'Foo Bar'])
  })
})

describe('parseRarityCuratedFilterList', () => {
  test('splits domain:key with extra colons in key', () => {
    expect(parseRarityCuratedFilterList('outfit_male:128:3')).toEqual([
      { domain: 'outfit_male', key: '128:3' },
    ])
  })

  test('serializes round-trip with encode', () => {
    const entries = [{ domain: 'quest' as const, key: 'A, Story' }]
    const s = serializeRarityCuratedList(entries)
    expect(parseRarityCuratedFilterList(s, { decodeUri: true })).toEqual(entries)
  })
})
