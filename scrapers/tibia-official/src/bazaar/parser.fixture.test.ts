import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'bun:test'
import { CHARACTER_TRADE_SUBTOPIC_PAST } from './http'
import { parseBazaarAuctionPage } from './parser'

const fixturesDir = join(import.meta.dir, '../../fixtures')

const bazaarAuctionCurrentFixturePath = join(
  fixturesDir,
  'tibia-bazaar-character-trades-auction-current.html',
)

const bazaarAuctionHistoryFixturePath = join(
  fixturesDir,
  'tibia-bazaar-character-trades-auction-history.html',
)

describe('parseBazaarAuctionPage — character bazaar auction HTML', () => {
  it('parses the saved current-auction page without fetching extra list pages', async () => {
    const raw = readFileSync(bazaarAuctionCurrentFixturePath, 'utf8')
    expect(raw).toContain('Auction Details')

    const parsed = await parseBazaarAuctionPage(raw, {
      skipPagedExtras: true,
      requestDelay: 0,
    })

    expect(parsed.auctionId).toBe(2_112_001)
    expect(parsed.nickname).toBe('Zero Curse')
    expect(parsed.auctionEnd).toBe(1_774_256_400)
    expect(parsed.level).toBe(607)
    expect(parsed.vocationName).toBe('Royal Paladin')
    expect(parsed.world).toBe('Descubra')
    expect(parsed.achievementPoints).toBe(589)
    expect(parsed.huntingTaskPoints).toBe(365)
    expect(parsed.achievements.length).toBe(212)

    expect(parsed.storeItems.length).toBe(8)
    expect(parsed.storeItems[0]).toEqual({ itemKey: '23374', amount: 285 })
    expect(parsed.storeItems[0]).not.toHaveProperty('name')
    expect(parsed.outfits.length).toBe(30)
    expect(parsed.mounts.length).toBe(30)
    expect(parsed.outfits[0]).toEqual(
      expect.objectContaining({ lookTypeId: expect.any(String), type: expect.any(Number) }),
    )
    expect(parsed.outfits[0]).not.toHaveProperty('name')
    expect(typeof parsed.mounts[0]).toBe('string')

    expect(parsed.achievements.slice(0, 5)).toEqual([
      '550',
      '490',
      '585',
      '60',
      '66',
    ])

    expect(parsed.quests.length).toBeGreaterThan(0)
    expect(parsed.quests).toContain('the_ice_islands')

    expect(parsed.featuredItems.length).toBe(0)
    expect(parsed.items.length).toBe(76)
    expect(parsed.items.find((row) => row.itemKey === '761')).toEqual({
      itemKey: '761',
      amount: 59,
    })
    expect(parsed.items.find((row) => row.itemKey === '2828')).toEqual({
      itemKey: '2828',
      amount: 2,
    })
    expect(parsed.items.find((row) => row.itemKey === '21755')).toEqual({
      itemKey: '21755',
      amount: 128,
    })

    expect(parsed.bestiary.entries.length).toBe(628)
    expect(parsed.bestiary.entries[0]).toEqual({
      slug: 'acidblob',
      step: 1,
      kills: 38,
      masteryUnlocked: false,
    })
    const midnight = parsed.bestiary.entries.find((e) => e.slug === 'midnightpanther')
    expect(midnight).toEqual({
      slug: 'midnightpanther',
      step: 0,
      kills: 0,
      masteryUnlocked: false,
    })
    expect(parsed.bosstiary.entries.length).toBe(166)
    expect(parsed.bosstiary.entries[0]).toEqual({
      slug: 'abyssador',
      step: 3,
      kills: 172,
    })
  })

  it('parses auction end (CET) and core fields from a past-trades / history snapshot', async () => {
    const raw = readFileSync(bazaarAuctionHistoryFixturePath, 'utf8')
    expect(raw).toContain('pastcharactertrades')

    const parsed = await parseBazaarAuctionPage(raw, {
      skipPagedExtras: true,
      requestDelay: 0,
      characterTradeSubtopic: CHARACTER_TRADE_SUBTOPIC_PAST,
    })

    expect(parsed.auctionId).toBe(2_112_001)
    expect(parsed.nickname).toBe('Zero Curse')
    expect(parsed.auctionEnd).toBe(1_774_256_400)
    expect(parsed.bidValue).toBe(7_500)
    expect(parsed.hasBeenBidded).toBe(true)
    expect(parsed.world).toBe('Descubra')
  })
})
