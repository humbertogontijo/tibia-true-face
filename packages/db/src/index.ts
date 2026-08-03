import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import * as schema from './schema'

export { DEFAULT_DATABASE_URL, getDatabaseUrl } from './databaseConfig'
export * from './schema'
export { snowflakeColumn } from './snowflakeColumn'
export {
  upsertFromAuction,
  updateAuctionsFromListBlocks,
  auctionIdsNotYetInDb,
  auctionIdsWithLegacyItemsJson,
} from './auctionPersist'
export {
  replaceCharacterInputCompendium,
  loadCharacterInputCompendium,
} from './compendiumSync'
export type { CharacterInputCompendium, CompendiumSnapshot } from './compendiumSync'
export { replaceAuctionRelationsFromParsed } from './auctionSnapshot'
export {
  getEffectiveAchievementIds,
  getEffectiveAchievementIdsForTibiaAuction,
  getEffectiveBestiaryProgress,
  getEffectiveBestiaryProgressForTibiaAuction,
  getEffectiveBosstiaryProgress,
  getEffectiveBosstiaryProgressForTibiaAuction,
  getEffectiveQuestKeys,
  getEffectiveQuestKeysForTibiaAuction,
  getLinkedAuctionCompendiumSlugSets,
} from './effectiveCompendium'
export {
  getAchievementCooccurrencePcts,
  achievementCohortMinOverlap,
  ACHIEVEMENT_COHORT_MIN_OVERLAP_RATIO,
  type AchievementCooccurrenceResult,
} from './achievementCooccurrence'
export {
  getActiveMwcTitlesForWorld,
  getAllMiniWorldChangeStates,
  getGlobalMwcTitles,
  getMiniWorldChangeStateForWorld,
  MWC_GLOBAL_WORLD_SENTINEL,
  type MiniWorldChangeWorldState,
} from './miniWorldChangeState'
export {
  assignWorldsForConnection,
  decryptObserverBearer,
  deleteObserverConnectionForUser,
  encryptObserverBearer,
  flattenAssignedWorlds,
  getObserverConnectionById,
  getObserverConnectionForUser,
  getObserverCoverageSummary,
  getPreferredWorldsForUser,
  listActiveObserverConnections,
  listKnownWorldNamesFromDb,
  markObserverConnectionAuthFailed,
  markObserverConnectionOk,
  resolveObserverSourceForWorld,
  revokeObserverConnection,
  updateObserverConnectionBearer,
  upsertObserverConnection,
  type ObserverConnectionRow,
  type ResolvedObserverWorldSource,
} from './observerConnection'
export {
  getRarityCatalogPctsForMetric,
  rebuildRarityCatalog,
  liveAchievementHolderCountsBySlug,
  liveBestiaryHolderCountsBySlug,
  liveBosstiaryHolderCountsBySlug,
  liveQuestHolderCountsBySlug,
  liveOutfitHolderCountsBySlug,
  liveMountHolderCountsBySlug,
  type RarityCatalogMetric,
  type RarityCatalogPctMetric,
  getRarityPopulationSnapshot,
  type RarityPopulationSnapshot,
  getRarityCatalogStats,
  getRarityCatalogItems,
  type RarityCatalogStats,
  type RarityCatalogBandCounts,
  type RarityCatalogMetricStats,
  type RarityCatalogItemsPayload,
  type RarityCatalogItemRow,
} from './rarityCatalog'
export { hashAuctionHtml } from './auctionHtml'
export { rebuildPointStats } from './pointStatsRebuild'
export {
  getLatestPointStatsRunId,
  getPointStatSnapshotForCharacter,
  getPointStatSnapshotsForCharacterIds,
  getPointStatsSummary,
  getPointStatsFilters,
  getPointStatsDistribution,
  getPointStatsLeaders,
  getPointStatWorldsForCharacters,
  getCharacterNames,
} from './pointStatsQuery'
export type { PointStatsSummaryRow, PointStatSnapshotData } from './pointStatsQuery'
export function createDb(connectionString: string) {
  const client = postgres(connectionString)
  return drizzle(client, { schema })
}

export type Db = ReturnType<typeof createDb>
