import { describe, expect, test } from 'bun:test'
import { assignWorldsForConnection } from './observerConnection'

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
