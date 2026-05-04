/**
 * Non-scraper DB aggregation jobs. elephantmq queue name **`aggregation`**.
 */
export const aggregationQueueName = 'aggregation' as const

export const rarityCatalogTaskIdentifiers = {
  REBUILD: 'rarity_catalog_rebuild',
} as const

export const pointStatsTaskIdentifiers = {
  REBUILD: 'point_stats_rebuild',
} as const

export const aggregationSharedJobOpts = {
  maxAttempts: 3 as const,
}
