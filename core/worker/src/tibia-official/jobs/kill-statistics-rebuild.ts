/**
 * Daily worker path: tibiamaps `latest` only (see boss-chances-pipeline).
 * Full history + gap fill run in {@link runBossChancesMigration}.
 */
export {
  runBossChancesLatestJob as runBossChancesRebuildJob,
  type BossChancesLatestJobResult as BossChancesRebuildJobResult,
} from './boss-chances-pipeline'
