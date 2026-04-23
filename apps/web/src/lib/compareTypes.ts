/** Response from GET /characters/:id/compare/:otherId */

export type CompareCompendiumResponse = {
  totalCharacters: number
  achievements: {
    totalA: number
    totalB: number
    onlyA: string[]
    onlyB: string[]
    both: string[]
    rows: {
      slug: string
      populationPct: number
      onA: boolean
      onB: boolean
      displayName: string
      spoiler: string | null
    }[]
  }
  bestiary: {
    totalA: number
    totalB: number
    onlyA: string[]
    onlyB: string[]
    both: string[]
    rows: {
      slug: string
      populationPct: number
      displayNameA: string | null
      displayNameB: string | null
      a: { step: number; kills: number; masteryUnlocked: boolean } | null
      b: { step: number; kills: number; masteryUnlocked: boolean } | null
    }[]
  }
  bosstiary: {
    totalA: number
    totalB: number
    onlyA: string[]
    onlyB: string[]
    both: string[]
    rows: {
      slug: string
      populationPct: number
      displayNameA: string | null
      displayNameB: string | null
      a: { step: number; kills: number } | null
      b: { step: number; kills: number } | null
    }[]
  }
}
