import { describe, expect, test } from 'bun:test'
import { pointStatGemsComposite, pointStatShareToTier, POINT_STAT_TIER_MAX_SHARE } from './pointStats'

describe('pointStatShareToTier', () => {
  test('null and non-finite → null', () => {
    expect(pointStatShareToTier(null)).toBeNull()
    expect(pointStatShareToTier(undefined)).toBeNull()
    expect(pointStatShareToTier(Number.NaN)).toBeNull()
  })

  test('boundary cutoffs (inclusive max share per band)', () => {
    expect(pointStatShareToTier(0.5)).toBe('mythic')
    expect(pointStatShareToTier(POINT_STAT_TIER_MAX_SHARE.mythic)).toBe('mythic')
    expect(pointStatShareToTier(1.1)).toBe('rare')
    expect(pointStatShareToTier(POINT_STAT_TIER_MAX_SHARE.rare)).toBe('rare')
    expect(pointStatShareToTier(5.1)).toBe('uncommon')
    expect(pointStatShareToTier(POINT_STAT_TIER_MAX_SHARE.uncommon)).toBe('uncommon')
    expect(pointStatShareToTier(20.1)).toBe('common')
    expect(pointStatShareToTier(POINT_STAT_TIER_MAX_SHARE.common)).toBe('common')
    expect(pointStatShareToTier(50.1)).toBe('floor')
  })
})

describe('pointStatGemsComposite', () => {
  test('all null → null', () => {
    expect(pointStatGemsComposite(null, null, null)).toBeNull()
  })
  test('sums present parts, treats missing as 0', () => {
    expect(pointStatGemsComposite(1, 2, 3)).toBe(6)
    expect(pointStatGemsComposite(1, null, null)).toBe(1)
  })
})
