import type { AchievementCategory, CharacterCompletenessInput, AchievementAvailability } from '@tibia-true-face/shared'

export type CompareCompletenessBreakdown = CharacterCompletenessInput & {
  ratio: number | null
}

/** Response from GET /characters/:id/compare (solo) or /characters/:id/compare/:otherId (duo) */

export type CompareCompendiumResponse = {
  mode: 'duo' | 'solo'
  subjectAName: string
  subjectBName?: string
  totalCharacters: number
  completeness: {
    a: CompareCompletenessBreakdown | null
    b?: CompareCompletenessBreakdown | null
  }
  achievements: {
    totalA: number
    totalB: number
    onlyA: string[]
    onlyB: string[]
    both: string[]
    rows: {
      achievementId: string
      populationPct: number
      coOccurrencePct: number
      onA: boolean
      onB: boolean
      displayName: string
      spoiler: string | null
      category: AchievementCategory
      points: number | null
      grade: number | null
      availability: AchievementAvailability
      availableFrom: string | null
      availableUntil: string | null
      linkedQuestSlugs: string[]
      mwcTitle: string | null
      questTimeRaw: string | null
    }[]
    cohortSize: number
    cohortMinOverlap: number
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
  quests: {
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
      legend: string | null
    }[]
  }
}
