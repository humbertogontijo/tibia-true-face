export type ObserverWorldCoverageDto = {
  worldName: string
  mwcTracked: boolean
  raidTracked: boolean
  bootDetectedAt: string | null
  mwcObservedAt: string | null
  raidObservedAt: string | null
}

export type ObserverCoverageDto = {
  coveredCount: number
  activeConnections: number
  bootDetectedToday: number
  coveredWorlds: string[]
  raidCoveredWorlds: string[]
  boosts: {
    available: boolean
    observedAt: string | null
    boostedCreatureName: string | null
    boostedBossName: string | null
  }
  worlds: ObserverWorldCoverageDto[]
}

export const EMPTY_OBSERVER_COVERAGE: ObserverCoverageDto = {
  coveredCount: 0,
  activeConnections: 0,
  bootDetectedToday: 0,
  coveredWorlds: [],
  raidCoveredWorlds: [],
  boosts: {
    available: false,
    observedAt: null,
    boostedCreatureName: null,
    boostedBossName: null,
  },
  worlds: [],
}

export function emptyObserverCoverage(): ObserverCoverageDto {
  return EMPTY_OBSERVER_COVERAGE
}

export function coverageForWorld(
  coverage: ObserverCoverageDto,
  worldName: string | null,
): ObserverWorldCoverageDto | null {
  if (!worldName) return null
  const key = worldName.toLowerCase()
  return (
    coverage.worlds.find((w) => w.worldName.toLowerCase() === key) ?? {
      worldName,
      mwcTracked: coverage.coveredWorlds.some((w) => w.toLowerCase() === key),
      raidTracked: coverage.raidCoveredWorlds.some((w) => w.toLowerCase() === key),
      bootDetectedAt: null,
      mwcObservedAt: null,
      raidObservedAt: null,
    }
  )
}
