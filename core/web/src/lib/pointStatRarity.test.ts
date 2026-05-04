import { describe, expect, test } from 'bun:test'
import { pointStatTierToTileTone, toneForPointStatFromSnapshot } from './pointStatRarity'
import type { PublicPointStatSnapshot } from '@tibia-true-face/shared'

describe('pointStatTierToTileTone', () => {
  test('maps tiers to tile tones', () => {
    expect(pointStatTierToTileTone('mythic')).toBe('red')
    expect(pointStatTierToTileTone('rare')).toBe('amber')
    expect(pointStatTierToTileTone('uncommon')).toBe('green')
    expect(pointStatTierToTileTone('common')).toBe('blue')
    expect(pointStatTierToTileTone('floor')).toBe('neutral')
  })
  test('nullish or unknown → neutral', () => {
    expect(pointStatTierToTileTone(null)).toBe('neutral')
    expect(pointStatTierToTileTone('')).toBe('neutral')
    expect(pointStatTierToTileTone('nope')).toBe('neutral')
  })
})

describe('toneForPointStatFromSnapshot', () => {
  const base: PublicPointStatSnapshot = {
    asOf: '2020-01-01T00:00:00.000Z',
    runId: '1',
    achievement: { value: 100, share: 2, tier: 'rare' },
  }
  test('uses tier for known metric', () => {
    expect(toneForPointStatFromSnapshot(base, 'achievement')).toBe('amber')
  })
  test('missing snapshot or metric block → null', () => {
    expect(toneForPointStatFromSnapshot(null, 'achievement')).toBeNull()
    expect(toneForPointStatFromSnapshot(base, 'boss')).toBeNull()
  })
})
