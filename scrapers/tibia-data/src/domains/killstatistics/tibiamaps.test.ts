import { describe, expect, it } from 'bun:test'
import {
  bossKillsFromTibiaMapsDay,
  listDateYmdsInclusive,
  parseTibiaMapsKillStatsDay,
  tibiaMapsKillStatsDayUrl,
  tibiaMapsWorldSlug,
} from './tibiamaps'

const sampleDay = {
  killstatistics: {
    world: 'Antica',
    entries: [
      {
        race: 'Abyssador',
        last_day_players_killed: 0,
        last_day_killed: 2,
        last_week_players_killed: 0,
        last_week_killed: 14,
      },
      {
        race: '  Ferumbras  ',
        last_day_players_killed: 1,
        last_day_killed: 0,
      },
    ],
  },
}

describe('tibiamaps kill stats', () => {
  it('builds world slug and day URL', () => {
    expect(tibiaMapsWorldSlug('Antica')).toBe('antica')
    expect(tibiaMapsKillStatsDayUrl('Antica', '2026-07-30')).toBe(
      'https://raw.githubusercontent.com/tibiamaps/tibia-kill-stats/main/data/antica/2026-07-30.json',
    )
  })

  it('parses TibiaData-shaped day JSON into BossKills', () => {
    const day = parseTibiaMapsKillStatsDay(sampleDay)
    expect(day.killstatistics.world).toBe('Antica')
    const kills = bossKillsFromTibiaMapsDay(day)
    expect(kills.Abyssador).toEqual({ playersKilled: 0, killedByPlayers: 2 })
    expect(kills.Ferumbras).toEqual({ playersKilled: 1, killedByPlayers: 0 })
  })

  it('lists inclusive date ranges', () => {
    expect(listDateYmdsInclusive('2026-07-29', '2026-07-30')).toEqual([
      '2026-07-29',
      '2026-07-30',
    ])
    expect(listDateYmdsInclusive('2026-07-31', '2026-07-30')).toEqual([])
  })

  it('rejects invalid payloads', () => {
    expect(() => parseTibiaMapsKillStatsDay({})).toThrow(/killstatistics/)
  })
})
