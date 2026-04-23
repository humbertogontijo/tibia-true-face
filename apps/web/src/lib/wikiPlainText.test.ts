import { describe, expect, it } from 'bun:test'
import {
  parseWikiSpoilerSegments,
  tibiaFandomWikiArticleUrl,
} from './wikiPlainText'

describe('tibiaFandomWikiArticleUrl', () => {
  it('uses underscores for spaces', () => {
    expect(tibiaFandomWikiArticleUrl('Noble Lion')).toBe(
      'https://tibia.fandom.com/wiki/Noble_Lion',
    )
  })

  it('encodes subpages', () => {
    expect(tibiaFandomWikiArticleUrl('Updates/12.60')).toBe(
      'https://tibia.fandom.com/wiki/Updates/12.60',
    )
  })
})

describe('parseWikiSpoilerSegments', () => {
  it('parses [[Page|Label]] and surrounding text', () => {
    expect(parseWikiSpoilerSegments('Kill [[Energized Raging Mage|the mage]] twice.')).toEqual([
      { type: 'text', text: 'Kill ' },
      { type: 'link', page: 'Energized Raging Mage', label: 'the mage' },
      { type: 'text', text: ' twice.' },
    ])
  })

  it('parses [[Page]] without label', () => {
    expect(parseWikiSpoilerSegments('See [[Noble Lion]] for details.')).toEqual([
      { type: 'text', text: 'See ' },
      { type: 'link', page: 'Noble Lion', label: 'Noble Lion' },
      { type: 'text', text: ' for details.' },
    ])
  })

  it('returns empty for null/blank', () => {
    expect(parseWikiSpoilerSegments(null)).toEqual([])
    expect(parseWikiSpoilerSegments('   ')).toEqual([])
  })

  it('returns plain text when no wiki links', () => {
    expect(parseWikiSpoilerSegments('Plain only.')).toEqual([{ type: 'text', text: 'Plain only.' }])
  })
})
