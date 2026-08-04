import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  OBSERVER_MAX_MWC_RULES,
  activeMwcTitlesForWorld,
  groupMiniWorldChangesByWorld,
  isWorldRaidCapable,
  listRaidCapableWorlds,
  maskObserverToken,
  normalizeObserverAccessToken,
  parseBoostedCreatureResponse,
  parseMiniWorldChangeNotifications,
  parseObserverExploredAreas,
  parseObserverLoginResult,
  parseObserverMwcWorlds,
  parseObserverStatus,
  parseRaidAnnouncements,
} from './client'
import { OBSERVER_ENDPOINTS } from './endpoints'

const fixture = JSON.parse(
  readFileSync(join(import.meta.dir, '../fixtures/mini-world-changes.sample.json'), 'utf8'),
)

describe('parseMiniWorldChangeNotifications', () => {
  it('parses confirmed wire shape', () => {
    const entries = parseMiniWorldChangeNotifications(fixture)
    expect(entries.length).toBe(3)
    expect(entries[0]?.title).toBe('Kingsday Mini World Change')
    expect(entries[0]?.body).toBe('Sample body')
    expect(entries[0]?.notificationId).toBe(1)
  })

  it('groups by world', () => {
    const byWorld = groupMiniWorldChangesByWorld(parseMiniWorldChangeNotifications(fixture))
    expect(byWorld.get('Antica')).toEqual([
      'Kingsday Mini World Change',
      'Nightmare Isles Mini World Change',
    ])
  })

  it('resolves active titles for a world', () => {
    const byWorld = groupMiniWorldChangesByWorld(parseMiniWorldChangeNotifications(fixture))
    const active = activeMwcTitlesForWorld(byWorld, 'Antica')
    expect(active.has('kingsday mini world change')).toBe(true)
    expect(active.has('bank robbery mini world change')).toBe(false)
  })
})

describe('parseObserverMwcWorlds', () => {
  it('parses unique worlds and truncates to max', () => {
    expect(parseObserverMwcWorlds(' Yubra, yubra, Sombra ')).toEqual(['Yubra', 'Sombra'])
    const many = 'A,B,C,D,E,F,G'
    expect(parseObserverMwcWorlds(many)).toHaveLength(OBSERVER_MAX_MWC_RULES)
  })
})

describe('OBSERVER_ENDPOINTS', () => {
  it('includes pairing and MWC routes', () => {
    expect(OBSERVER_ENDPOINTS.accountLoginWithAccessToken.path).toBe(
      '/Account/LoginWithAccessToken',
    )
    expect(OBSERVER_ENDPOINTS.miniWorldChanges.auth).toBe(true)
    expect(OBSERVER_ENDPOINTS.status.auth).toBe(false)
  })

  it('documents POST payloads for mutations', () => {
    expect(OBSERVER_ENDPOINTS.accountLogin.body).toBeNull()
    expect(OBSERVER_ENDPOINTS.settingsStoreUserSettings.body).toBe('UserSettings')
    expect(OBSERVER_ENDPOINTS.news.response).toBe('NewsNotificationData')
  })
})

describe('parseObserverLoginResult', () => {
  it('parses success with bearer', () => {
    const r = parseObserverLoginResult({
      status: 'success',
      bearerToken: 'abc.def.ghi',
      accounts: [],
    })
    expect(r.status).toBe('success')
    expect(r.bearerToken).toBe('abc.def.ghi')
  })

  it('parses invalidAccessToken', () => {
    const r = parseObserverLoginResult({
      status: 'invalidAccessToken',
      bearerToken: null,
    })
    expect(r.status).toBe('invalidAccessToken')
    expect(r.bearerToken).toBeNull()
  })
})

describe('normalizeObserverAccessToken', () => {
  it('trims and lowercases like the official Android input field', () => {
    expect(normalizeObserverAccessToken(' AbC12 ')).toBe('abc12')
  })

  it('rejects malformed tokens', () => {
    expect(() => normalizeObserverAccessToken('ab')).toThrow()
  })
})

describe('parseObserverStatus / maskObserverToken', () => {
  it('parses status', () => {
    const s = parseObserverStatus({
      isAvailable: true,
      minimalClientVersion: '1.1.5',
      dynamicClientSettings: {},
    })
    expect(s.isAvailable).toBe(true)
    expect(s.minimalClientVersion).toBe('1.1.5')
  })

  it('masks tokens', () => {
    expect(maskObserverToken('abcdefghij')).toBe('••••ghij')
  })
})

describe('listRaidCapableWorlds / isWorldRaidCapable', () => {
  const catalog = [
    { areaId: 1, name: 'Thais' },
    { areaId: 2, name: 'Venore' },
    { areaId: 3, name: 'Carlin' },
  ]

  it('requires every catalog area', () => {
    expect(isWorldRaidCapable([1, 2, 3], [1, 2, 3])).toBe(true)
    expect(isWorldRaidCapable([1, 2], [1, 2, 3])).toBe(false)
    expect(isWorldRaidCapable([1, 2, 3, 4], [1, 2, 3])).toBe(true)
    expect(isWorldRaidCapable([], [1])).toBe(false)
    expect(isWorldRaidCapable([1], [])).toBe(false)
  })

  it('lists fully unlocked worlds only', () => {
    const capable = listRaidCapableWorlds(
      [
        {
          world: 'Antica',
          exploredAreas: [
            { areaId: 1, name: 'Thais' },
            { areaId: 2, name: 'Venore' },
            { areaId: 3, name: 'Carlin' },
          ],
        },
        {
          world: 'Yubra',
          exploredAreas: [
            { areaId: 1, name: 'Thais' },
            { areaId: 2, name: 'Venore' },
          ],
        },
      ],
      catalog,
    )
    expect(capable).toEqual(['Antica'])
  })

  it('parses explored areas with loose wire shapes', () => {
    const explored = parseObserverExploredAreas({
      worlds: [
        {
          worldName: 'Yubra',
          regionIds: [1, '2', 3],
        },
        {
          world: 'Antica',
          exploredAreas: [{ areaId: '1' }, { id: 2, areaName: 'Venore' }, 3],
        },
      ],
    })
    expect(explored).toEqual([
      {
        world: 'Yubra',
        exploredAreas: [
          { areaId: 1, name: '1' },
          { areaId: 2, name: '2' },
          { areaId: 3, name: '3' },
        ],
      },
      {
        world: 'Antica',
        exploredAreas: [
          { areaId: 1, name: '1' },
          { areaId: 2, name: 'Venore' },
          { areaId: 3, name: '3' },
        ],
      },
    ])
    expect(listRaidCapableWorlds(explored, catalog)).toEqual(['Antica', 'Yubra'])
  })
})

describe('parseRaidAnnouncements / parseBoostedCreatureResponse', () => {
  it('parses raid announcements', () => {
    const items = parseRaidAnnouncements([
      {
        raidId: 'r1',
        announcementDate: '2026-08-03T10:00:00+00:00',
        startDate: '2026-08-03T11:00:00+00:00',
        worldName: 'Antica',
        areaName: 'Thais',
        subareaName: 'Thais City',
        ruleIds: ['x'],
      },
    ])
    expect(items).toHaveLength(1)
    expect(items[0]?.worldName).toBe('Antica')
    expect(items[0]?.subareaName).toBe('Thais City')
  })

  it('parses boosted creature dashboard', () => {
    const r = parseBoostedCreatureResponse({
      boostedCreature: { name: 'Rat', fileName: 'rat.gif' },
      boostedBoss: { name: 'Orshabaal', fileName: 'orshabaal.gif' },
    })
    expect(r.boostedCreature?.name).toBe('Rat')
    expect(r.boostedBoss?.fileName).toBe('orshabaal.gif')
  })
})
