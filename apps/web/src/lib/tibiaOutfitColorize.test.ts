import { describe, expect, test } from 'bun:test'

import {
  TIBIA_V1_OUTFIT_PREVIEW_X,
  TIBIA_V1_OUTFIT_PREVIEW_Z,
  outfitPatternYPathIndices,
  tibiaV1OutfitAssetUrl,
} from '@/lib/tibiaOutfitColorize'
import { outfitPreviewCacheKey } from '@/lib/tibiaOutfitPreviewCache'

describe('outfitPatternYPathIndices', () => {
  test('base only', () => {
    expect(outfitPatternYPathIndices(0)).toEqual([1])
  })
  test('addon 1', () => {
    expect(outfitPatternYPathIndices(1)).toEqual([1, 2])
  })
  test('addon 2', () => {
    expect(outfitPatternYPathIndices(2)).toEqual([1, 3])
  })
  test('both addons', () => {
    expect(outfitPatternYPathIndices(3)).toEqual([1, 2, 3])
  })
})

describe('tibiaV1OutfitAssetUrl', () => {
  test('builds PNG path with defaults', () => {
    expect(tibiaV1OutfitAssetUrl(128, { template: false, y: 1 })).toBe(
      `/v1/outfits/128/${TIBIA_V1_OUTFIT_PREVIEW_Z}_1_${TIBIA_V1_OUTFIT_PREVIEW_X}.png`,
    )
  })
  test('template suffix', () => {
    expect(tibiaV1OutfitAssetUrl(128, { template: true, y: 2, z: 2, x: 1 })).toBe(
      '/v1/outfits/128/2_2_1_template.png',
    )
  })
})

describe('outfitPreviewCacheKey', () => {
  test('stable join', () => {
    expect(
      outfitPreviewCacheKey({
        lookTypeId: 128,
        addons: 3,
        mountKey: '42',
        directionX: 3,
        head: 1,
        primary: 2,
        secondary: 3,
        detail: 4,
      }),
    ).toBe('128|3|42|3|1|2|3|4')
  })
})
