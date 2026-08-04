import { describe, expect, test } from 'bun:test'
import {
  assignRaidWorldsForConnection,
  assignWorldsForConnection,
  mergeWorldCatalogs,
  planRaidAssignments,
  resolveObserverWorldSelection,
} from './observerConnection'

describe('assignWorldsForConnection', () => {
  test('prefers preferred then fills catalog gaps', () => {
    const out = assignWorldsForConnection({
      preferred: ['Yubra', 'Sombra'],
      catalog: ['Antica', 'Calmera', 'Yubra'],
      coveredByOthers: new Set(['sombra']),
      maxSlots: 3,
    })
    expect(out).toEqual(['Yubra', 'Antica', 'Calmera'])
  })

  test('skips covered worlds', () => {
    const out = assignWorldsForConnection({
      preferred: [],
      catalog: ['A', 'B', 'C'],
      coveredByOthers: new Set(['a', 'b', 'c']),
      maxSlots: 5,
    })
    expect(out).toEqual([])
  })
})

describe('assignRaidWorldsForConnection', () => {
  test('assigns capable worlds not covered by others', () => {
    const out = assignRaidWorldsForConnection({
      capable: ['Antica', 'Yubra', 'Sombra'],
      coveredByOthers: new Set(['yubra']),
      maxSlots: 2,
    })
    expect(out).toEqual(['Antica', 'Sombra'])
  })
})

describe('planRaidAssignments', () => {
  const catalog = [1, 2, 3, 4]

  test('prefers the account with the most explored areas', () => {
    const plan = planRaidAssignments({
      catalogRegionIds: catalog,
      maxRulesPerConnection: 5,
      candidates: [
        {
          connectionId: 'small',
          worldName: 'Yubra',
          exploredRegionIds: [1, 2],
        },
        {
          connectionId: 'big',
          worldName: 'Yubra',
          exploredRegionIds: [1, 2, 3, 4],
        },
      ],
    })
    expect(plan.assignments).toHaveLength(1)
    expect(plan.assignments[0]?.connectionId).toBe('big')
    expect(plan.worldCoverage.get('yubra')?.complete).toBe(true)
  })

  test('allows multiple accounts on the same world for complementary areas', () => {
    const plan = planRaidAssignments({
      catalogRegionIds: catalog,
      maxRulesPerConnection: 5,
      candidates: [
        {
          connectionId: 'a',
          worldName: 'Yubra',
          exploredRegionIds: [1, 2],
        },
        {
          connectionId: 'b',
          worldName: 'Yubra',
          exploredRegionIds: [3, 4],
        },
      ],
    })
    expect(plan.assignments).toHaveLength(2)
    const ids = plan.assignments.map((x) => x.connectionId).sort()
    expect(ids).toEqual(['a', 'b'])
    expect(plan.worldCoverage.get('yubra')?.complete).toBe(true)
    expect(plan.worldCoverage.get('yubra')?.coveredRegionIds).toEqual([1, 2, 3, 4])
  })

  test('respects max rules per connection', () => {
    const plan = planRaidAssignments({
      catalogRegionIds: [1],
      maxRulesPerConnection: 1,
      candidates: [
        {
          connectionId: 'a',
          worldName: 'Antica',
          exploredRegionIds: [1],
        },
        {
          connectionId: 'a',
          worldName: 'Yubra',
          exploredRegionIds: [1],
        },
      ],
    })
    expect(plan.assignments).toHaveLength(1)
    expect(plan.byConnection.get('a')).toHaveLength(1)
  })

  test('skips zero-gain second account that duplicates covered areas', () => {
    const plan = planRaidAssignments({
      catalogRegionIds: catalog,
      maxRulesPerConnection: 5,
      candidates: [
        {
          connectionId: 'a',
          worldName: 'Yubra',
          exploredRegionIds: [1, 2, 3, 4],
        },
        {
          connectionId: 'b',
          worldName: 'Yubra',
          exploredRegionIds: [1, 2],
        },
      ],
    })
    expect(plan.assignments).toHaveLength(1)
    expect(plan.assignments[0]?.connectionId).toBe('a')
  })
})

describe('resolveObserverWorldSelection', () => {
  const catalog = ['Antica', 'Calmera', 'Yubra']

  test('resolves case-insensitively and keeps catalog casing', () => {
    const out = resolveObserverWorldSelection({
      requested: ['yubra', 'ANTICA'],
      catalog,
      coveredByOthers: new Set(),
    })
    expect(out).toEqual({ ok: true, worlds: ['Yubra', 'Antica'] })
  })

  test('rejects taken worlds', () => {
    const out = resolveObserverWorldSelection({
      requested: ['Yubra'],
      catalog,
      coveredByOthers: new Set(['yubra']),
    })
    expect(out).toEqual({
      ok: false,
      error: 'world_taken',
      detail: 'Yubra',
    })
  })

  test('rejects unknown and oversized lists', () => {
    expect(
      resolveObserverWorldSelection({
        requested: ['NoSuchWorld'],
        catalog,
        coveredByOthers: new Set(),
      }),
    ).toEqual({ ok: false, error: 'unknown_world', detail: 'NoSuchWorld' })

    expect(
      resolveObserverWorldSelection({
        requested: ['A', 'B', 'C', 'D', 'E', 'F'],
        catalog: ['A', 'B', 'C', 'D', 'E', 'F'],
        coveredByOthers: new Set(),
        maxSlots: 5,
      }),
    ).toEqual({ ok: false, error: 'too_many', detail: '5' })
  })
})

describe('mergeWorldCatalogs', () => {
  test('dedupes case-insensitively (first-seen casing) and sorts', () => {
    expect(mergeWorldCatalogs(['Yubra', 'antica'], ['Antica', 'Calmera'])).toEqual([
      'antica',
      'Calmera',
      'Yubra',
    ])
  })
})
