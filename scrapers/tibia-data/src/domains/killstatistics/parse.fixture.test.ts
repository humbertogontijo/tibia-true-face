import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'bun:test'
import {
  isKillStatisticsPageValid,
  parseKillStatisticsWorldOptions,
  parseLastDayBossKills,
} from './parse'

const fixturesDir = join(import.meta.dir, '../../../fixtures')
const anticaPath = join(fixturesDir, 'tibia-killstatistics-antica.html')

describe('kill statistics HTML (Antica fixture)', () => {
  it('parses rows and world list', () => {
    const raw = readFileSync(anticaPath, 'utf8')
    expect(isKillStatisticsPageValid(raw)).toBe(true)

    const worlds = parseKillStatisticsWorldOptions(raw)
    expect(worlds.length).toBeGreaterThan(10)
    expect(worlds).toContain('Antica')

    const kills = parseLastDayBossKills(raw)
    expect(Object.keys(kills).length).toBeGreaterThan(50)
    expect(kills['Abyssador']).toEqual(
      expect.objectContaining({
        playersKilled: expect.any(Number),
        killedByPlayers: expect.any(Number),
      }),
    )
  })
})
