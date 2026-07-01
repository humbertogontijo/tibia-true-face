import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  activeMwcTitlesForWorld,
  groupMiniWorldChangesByWorld,
  parseObserverMiniWorldChangesJson,
} from './client'

const fixture = JSON.parse(
  readFileSync(join(import.meta.dir, '../fixtures/mini-world-changes.sample.json'), 'utf8'),
)

describe('parseObserverMiniWorldChangesJson', () => {
  it('parses sample fixture', () => {
    const entries = parseObserverMiniWorldChangesJson(fixture)
    expect(entries.length).toBe(3)
    expect(entries[0]?.title).toBe('Kingsday Mini World Change')
  })

  it('groups by world', () => {
    const byWorld = groupMiniWorldChangesByWorld(parseObserverMiniWorldChangesJson(fixture))
    expect(byWorld.get('Antica')).toEqual([
      'Kingsday Mini World Change',
      'Nightmare Isles Mini World Change',
    ])
  })

  it('resolves active titles for a world', () => {
    const byWorld = groupMiniWorldChangesByWorld(parseObserverMiniWorldChangesJson(fixture))
    const active = activeMwcTitlesForWorld(byWorld, 'Antica')
    expect(active.has('kingsday mini world change')).toBe(true)
    expect(active.has('bank robbery mini world change')).toBe(false)
  })
})
