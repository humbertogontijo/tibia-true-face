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
  assignRaidWorldsForConnection,
  assignWorldsForConnection,
  decryptObserverBearer,
  deleteObserverConnectionForUser,
  encryptObserverBearer,
  flattenAssignedRaidWorlds,
  flattenAssignedWorlds,
  getObserverConnectionById,
  getObserverConnectionForUser,
  getObserverCoverageSummary,
  getPreferredWorldsForUser,
  listActiveObserverConnections,
  listKnownWorldNamesFromDb,
  markObserverConnectionAuthFailed,
  markObserverConnectionOk,
  mergeWorldCatalogs,
  planRaidAssignments,
  resolveObserverSourceForRaidWorld,
  resolveObserverSourceForWorld,
  resolveObserverWorldSelection,
  revokeObserverConnection,
  updateObserverConnectionBearer,
  updateObserverConnectionRaidWorlds,
  updateObserverConnectionWorlds,
  upsertObserverConnection,
  type ObserverConnectionRow,
  type ObserverCoverageSummary,
  type ObserverWorldCoverage,
  type PlanRaidAssignmentsResult,
  type RaidWorldAssignment,
  type RaidWorldCandidate,
  type ResolveObserverWorldSelectionResult,
  type ResolvedObserverWorldSource,
} from './observerConnection'
export {
  getAllRaidStates,
  getRaidStateForWorld,
  upsertRaidState,
  type RaidWorldState,
} from './raidState'
export {
  getDailyBoosts,
  upsertDailyBoosts,
  type DailyBoostsRow,
} from './dailyBoosts'
export {
  importRarityCatalogFromBazaarData,
  fetchBazaarDataRarity,
  getBazaarDataPopulationN,
  DEFAULT_BAZAAR_DATA_RARITY_URL,
  DEFAULT_BAZAAR_DATA_MANIFEST_URL,
  BAZAAR_DATA_POPULATION_STATE_KEY,
} from './bazaarDataImport'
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
