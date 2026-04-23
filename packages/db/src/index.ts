import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import * as schema from './schema'

export { DEFAULT_DATABASE_URL, getDatabaseUrl } from './databaseConfig'
export * from './schema'
export { snowflakeColumn } from './snowflakeColumn'
export {
  upsertFromBazaarAuction,
  updateAuctionsFromListBlocks,
} from './bazaarPersist'
export {
  replaceCharacterInputCompendium,
  loadCharacterInputCompendium,
} from './compendiumSync'
export type { CharacterInputCompendium, CompendiumSnapshot } from './compendiumSync'
export { replaceAuctionRelationsFromParsed } from './auctionSnapshot'
export {
  getEffectiveAchievementSlugs,
  getEffectiveBestiaryProgress,
  getEffectiveBosstiaryProgress,
} from './effectiveCompendium'
export {
  getRarityCatalogPctsForMetric,
  rebuildRarityCatalog,
  liveAchievementHolderCountsBySlug,
  liveBestiaryHolderCountsBySlug,
  liveBosstiaryHolderCountsBySlug,
  liveItemHolderCountsBySlug,
  liveQuestHolderCountsBySlug,
  liveOutfitSexHolderCountsBySlug,
  liveMountHolderCountsBySlug,
  type RarityCatalogMetric,
  type RarityCatalogPctMetric,
  getRarityPopulationSnapshot,
  type RarityPopulationSnapshot,
} from './rarityCatalog'
export { hashBazaarAuctionHtml } from './bazaarHtml'

export function createDb(connectionString: string) {
  const client = postgres(connectionString)
  return drizzle(client, { schema })
}

export type Db = ReturnType<typeof createDb>
