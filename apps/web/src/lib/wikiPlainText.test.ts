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

  it('parses {{Spoiler Section|Article|Label}} into wiki links', () => {
    expect(
      parseWikiSpoilerSegments(
        'Do {{Spoiler Section|The Ice Islands Quest|Nibelor 3: Artful Sabotage}} AND {{Spoiler Section|Meriana Quest|Tortoise Egg from Nargor Mission}}.',
      ),
    ).toEqual([
      { type: 'text', text: 'Do ' },
      { type: 'link', page: 'The Ice Islands Quest', label: 'Nibelor 3: Artful Sabotage' },
      { type: 'text', text: ' AND ' },
      { type: 'link', page: 'Meriana Quest', label: 'Tortoise Egg from Nargor Mission' },
      { type: 'text', text: '.' },
    ])
  })

  it('normalizes <br /> to newlines in text segments', () => {
    expect(parseWikiSpoilerSegments('Line one.<br />Line two.')).toEqual([
      { type: 'text', text: 'Line one.\nLine two.' },
    ])
  })

  it('strips other {{templates}} to a readable label (last pipe segment)', () => {
    expect(parseWikiSpoilerSegments('See {{Some Other|Foo|Bar}} here.')).toEqual([
      { type: 'text', text: 'See Bar here.' },
    ])
  })
})
