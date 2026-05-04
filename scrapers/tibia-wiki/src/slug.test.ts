import { describe, expect, test } from 'bun:test'

import { creatureDisplayNameToSlug } from '@tibia-true-face/shared/catalog/creatureSlug'

import { creatureSlugFromWiki } from './slug'

describe('creatureSlugFromWiki', () => {
  test('matches shared display-name slug', () => {
    const row = { name: 'Dragon Lord' }
    expect(creatureSlugFromWiki(row)).toBe(creatureDisplayNameToSlug('Dragon Lord'))
  })
})
