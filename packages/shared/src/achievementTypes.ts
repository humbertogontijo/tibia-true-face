/** Achievement metadata aligned with Tibia account-page HTML tables. */
export type ParsedAchievementCatalog = {
  achievementId: string
  displayName: string
  description: string | null
  grade: number | null
  secret: boolean
}
