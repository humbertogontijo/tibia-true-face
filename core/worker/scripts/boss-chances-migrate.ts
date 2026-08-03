/**
 * Migrate-time kill-stats backfill (archive + current tibiamaps repos → Postgres).
 *
 * Runs after Drizzle migrations (`packages/db` migrate script). Idempotent via
 * `boss_appearance_state.payload.lastKillStatsDateYmd` — already-caught-up worlds
 * only check `latest.json` and skip day files.
 *
 * Skip with `BOSS_CHANCES_SKIP_MIGRATE=1` (or legacy `BOSS_CHANCES_SKIP_ARCHIVE_BACKFILL=1`).
 */
import { createDb, getDatabaseUrl } from '@tibia-true-face/db'
import { workerAppConfig } from '../src/emq/config'
import { runBossChancesMigration } from '../src/tibia-official/jobs/boss-chances-pipeline'

if (workerAppConfig.bossChances.skipMigrate) {
  console.log('[boss-chances-migrate] skip (BOSS_CHANCES_SKIP_MIGRATE)')
  process.exit(0)
}

const databaseUrl = getDatabaseUrl()
const db = createDb(databaseUrl)

try {
  const result = await runBossChancesMigration(db)
  console.log('[boss-chances-migrate] result', JSON.stringify(result))
} catch (err) {
  console.error('[boss-chances-migrate] failed')
  console.error(err)
  process.exitCode = 1
} finally {
  // createDb() opens a postgres.js pool; end it so bun can exit into emq-bootstrap.
  await db.$client.end({ timeout: 5 })
}

console.log('[boss-chances-migrate] finished')
