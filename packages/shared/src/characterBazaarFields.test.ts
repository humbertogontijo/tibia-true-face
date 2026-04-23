import { describe, expect, it } from 'bun:test'
import { parseBazaarMountTradeGifUrl, parseBazaarOutfitTradeGifUrl } from './characterBazaarFields'

describe('parseBazaarOutfitTradeGifUrl', () => {
  it('parses look type and addon from Tibia trade outfit URL', () => {
    expect(
      parseBazaarOutfitTradeGifUrl(
        'https://static.tibia.com/images/charactertrade/outfits/1322_3.gif',
      ),
    ).toEqual({ lookTypeId: '1322', type: 3 })
  })

  it('clamps addon tier to 0–3', () => {
    expect(
      parseBazaarOutfitTradeGifUrl(
        'https://static.tibia.com/images/charactertrade/outfits/128_99.gif',
      ),
    ).toEqual({ lookTypeId: '128', type: 3 })
  })

  it('returns null when URL is not an outfit trade sprite', () => {
    expect(parseBazaarOutfitTradeGifUrl('https://example.com/x.gif')).toBeNull()
  })
})

describe('parseBazaarMountTradeGifUrl', () => {
  it('parses mount client id from Tibia trade mount URL', () => {
    expect(
      parseBazaarMountTradeGifUrl('https://static.tibia.com/images/charactertrade/mounts/373.gif'),
    ).toBe('373')
  })

  it('returns null for non-mount URLs', () => {
    expect(parseBazaarMountTradeGifUrl('https://static.tibia.com/images/charactertrade/objects/1.gif')).toBeNull()
  })
})
