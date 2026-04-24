/** Single boss entry from boss-chance / tracker data (exevo shape; keeps `lastAppearence` typo for JSON compat). */
export type BossStats = {
  name: string
  lastAppearence?: number
  currentChance?: number
  expectedIn?: number
  daysLeftForPossibleSpawns?: number[]
}

export type BossChances = {
  server: string
  bosses: BossStats[]
  lastUpdated: number
}
