import { and, count, eq, gte, isNotNull, lte, sql } from 'drizzle-orm'
import type { Db } from './index'
import {
  characters,
  pointStatsRun,
  characterPointStats,
  pointStatsGlobal,
  pointStatsHistogram,
} from './schema'

const LEADER_TOP_N = 100
const HIST_BUCKETS = 20

const T = { mythic: 1, rare: 5, uncommon: 20, common: 50 } as const

function tierFromSqlExpr(shareCol: string): string {
  return `CASE
    WHEN ${shareCol} IS NULL THEN NULL
    WHEN ${shareCol}::float <= ${T.mythic}::float THEN 'mythic'
    WHEN ${shareCol}::float <= ${T.rare}::float THEN 'rare'
    WHEN ${shareCol}::float <= ${T.uncommon}::float THEN 'uncommon'
    WHEN ${shareCol}::float <= ${T.common}::float THEN 'common'
    ELSE 'floor' END`
}

/**
 * Full rebuild: deletes prior runs, materializes merge + share/tier + global + hist + leaders.
 * Cohort: one row per `characters` row; merge rules match `mergeAuctionAndTibiaProfile` in API.
 * Numerics: auction-only columns when no listing; compendium is never a source.
 */
export async function rebuildPointStats(db: Db): Promise<{ runId: number; cohortCount: number }> {
  return await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`DELETE FROM point_stats_run`))

    const [cohortRow] = await tx.select({ c: count() }).from(characters)
    const cohortN = Math.max(0, Number(cohortRow?.c ?? 0))
    const nFloat = Math.max(1, cohortN)

    const [run] = await tx
      .insert(pointStatsRun)
      .values({ cohortCount: cohortN })
      .returning({ id: pointStatsRun.id, finishedAt: pointStatsRun.finishedAt })
    if (!run) throw new Error('point stats: insert run failed')

    const runId = run.id

    await tx.execute(
      sql.raw(`
CREATE TEMP TABLE _ps_m ON COMMIT DROP AS
SELECT
  c.id::bigint AS character_id,
  (CASE
    WHEN a.id IS NULL THEN cd.world
    WHEN c.character_data_id IS NULL THEN a.world
    WHEN a.auction_end IS NOT NULL
         AND (cd.information_timestamp IS NULL OR a.auction_end >= cd.information_timestamp)
    THEN a.world
    ELSE cd.world
  END) AS world_merged,
  (CASE
    WHEN a.id IS NULL THEN cd.vocation
    WHEN c.character_data_id IS NULL THEN a.vocation
    WHEN a.auction_end IS NOT NULL
         AND (cd.information_timestamp IS NULL OR a.auction_end >= cd.information_timestamp)
    THEN a.vocation
    ELSE cd.vocation
  END) AS vocation_merged,
  (CASE
    WHEN a.id IS NULL THEN cd.achievement_points
    WHEN c.character_data_id IS NULL THEN a.achievement_points
    WHEN a.auction_end IS NOT NULL
         AND (cd.information_timestamp IS NULL OR a.auction_end >= cd.information_timestamp)
    THEN a.achievement_points
    ELSE cd.achievement_points
  END) AS achievement_merged,
  (CASE WHEN a.id IS NULL THEN NULL ELSE a.hunting_task_points END) AS hunting_merged,
  (CASE WHEN a.id IS NULL THEN NULL ELSE a.charm_points_total END) AS charm_merged,
  (CASE WHEN a.id IS NULL THEN NULL ELSE a.boss_points END) AS boss_merged,
  (CASE WHEN a.id IS NULL THEN NULL ELSE a.animus_masteries END) AS animus_merged,
  (CASE
    WHEN a.id IS NULL THEN NULL
    ELSE (COALESCE(a.gem_lesser,0) + COALESCE(a.gem_regular,0) + COALESCE(a.gem_greater,0))
  END) AS gems_merged
FROM characters c
LEFT JOIN auction a ON a.auction_id = c.auction_id
LEFT JOIN character_data cd ON cd.id = c.character_data_id
`),
    )

    await tx.execute(
      sql.raw(`
INSERT INTO character_point_stats (
  run_id, character_id, world_merged, vocation_merged,
  achievement_merged, hunting_merged, charm_merged, boss_merged, animus_merged, gems_merged,
  achievement_share, hunting_share, charm_share, boss_share, animus_share, gems_share,
  achievement_tier, hunting_tier, charm_tier, boss_tier, animus_tier, gems_tier
)
SELECT
  ${runId}::bigint,
  b.character_id,
  b.world_merged,
  b.vocation_merged,
  b.achievement_merged,
  b.hunting_merged,
  b.charm_merged,
  b.boss_merged,
  b.animus_merged,
  b.gems_merged,
  ach.sh::real,
  hun.sh::real,
  cha.sh::real,
  bos.sh::real,
  ani.sh::real,
  gem.sh::real,
  ${tierFromSqlExpr('ach.sh')},
  ${tierFromSqlExpr('hun.sh')},
  ${tierFromSqlExpr('cha.sh')},
  ${tierFromSqlExpr('bos.sh')},
  ${tierFromSqlExpr('ani.sh')},
  ${tierFromSqlExpr('gem.sh')}
FROM _ps_m b
LEFT JOIN (
  SELECT d.v, (100.0 * SUM(d.cnt) OVER (ORDER BY d.v DESC) / ${nFloat}::float) AS sh
  FROM (SELECT achievement_merged AS v, count(*)::bigint AS cnt FROM _ps_m WHERE achievement_merged IS NOT NULL GROUP BY achievement_merged) d
) ach ON b.achievement_merged IS NOT DISTINCT FROM ach.v
LEFT JOIN (
  SELECT d.v, (100.0 * SUM(d.cnt) OVER (ORDER BY d.v DESC) / ${nFloat}::float) AS sh
  FROM (SELECT hunting_merged AS v, count(*)::bigint AS cnt FROM _ps_m WHERE hunting_merged IS NOT NULL GROUP BY hunting_merged) d
) hun ON b.hunting_merged IS NOT DISTINCT FROM hun.v
LEFT JOIN (
  SELECT d.v, (100.0 * SUM(d.cnt) OVER (ORDER BY d.v DESC) / ${nFloat}::float) AS sh
  FROM (SELECT charm_merged AS v, count(*)::bigint AS cnt FROM _ps_m WHERE charm_merged IS NOT NULL GROUP BY charm_merged) d
) cha ON b.charm_merged IS NOT DISTINCT FROM cha.v
LEFT JOIN (
  SELECT d.v, (100.0 * SUM(d.cnt) OVER (ORDER BY d.v DESC) / ${nFloat}::float) AS sh
  FROM (SELECT boss_merged AS v, count(*)::bigint AS cnt FROM _ps_m WHERE boss_merged IS NOT NULL GROUP BY boss_merged) d
) bos ON b.boss_merged IS NOT DISTINCT FROM bos.v
LEFT JOIN (
  SELECT d.v, (100.0 * SUM(d.cnt) OVER (ORDER BY d.v DESC) / ${nFloat}::float) AS sh
  FROM (SELECT animus_merged AS v, count(*)::bigint AS cnt FROM _ps_m WHERE animus_merged IS NOT NULL GROUP BY animus_merged) d
) ani ON b.animus_merged IS NOT DISTINCT FROM ani.v
LEFT JOIN (
  SELECT d.v, (100.0 * SUM(d.cnt) OVER (ORDER BY d.v DESC) / ${nFloat}::float) AS sh
  FROM (SELECT gems_merged AS v, count(*)::bigint AS cnt FROM _ps_m WHERE gems_merged IS NOT NULL GROUP BY gems_merged) d
) gem ON b.gems_merged IS NOT DISTINCT FROM gem.v
`),
    )

    const stats = [
      'achievement',
      'hunting_task',
      'charm_total',
      'boss',
      'animus',
      'gems',
    ] as const
    const col: Record<(typeof stats)[number], { m: string; t: string }> = {
      achievement: { m: 'achievement_merged', t: 'achievement' },
      hunting_task: { m: 'hunting_merged', t: 'hunting_task' },
      charm_total: { m: 'charm_merged', t: 'charm_total' },
      boss: { m: 'boss_merged', t: 'boss' },
      animus: { m: 'animus_merged', t: 'animus' },
      gems: { m: 'gems_merged', t: 'gems' },
    }

    const valueCol: Record<
      (typeof stats)[number],
      | typeof characterPointStats.achievementMerged
      | typeof characterPointStats.huntingMerged
      | typeof characterPointStats.charmMerged
      | typeof characterPointStats.bossMerged
      | typeof characterPointStats.animusMerged
      | typeof characterPointStats.gemsMerged
    > = {
      achievement: characterPointStats.achievementMerged,
      hunting_task: characterPointStats.huntingMerged,
      charm_total: characterPointStats.charmMerged,
      boss: characterPointStats.bossMerged,
      animus: characterPointStats.animusMerged,
      gems: characterPointStats.gemsMerged,
    }

    for (const s of stats) {
      const mcol = col[s].m
      await tx.execute(
        sql.raw(`
INSERT INTO point_stats_global (run_id, stat, n_non_null, min_val, max_val, p25, p50, p75, p90)
SELECT
  ${runId}::bigint,
  '${col[s].t}',
  (SELECT count(*)::int FROM character_point_stats WHERE run_id = ${runId} AND ${mcol} IS NOT NULL),
  (SELECT min(${mcol})::int FROM character_point_stats WHERE run_id = ${runId} AND ${mcol} IS NOT NULL),
  (SELECT max(${mcol})::int FROM character_point_stats WHERE run_id = ${runId} AND ${mcol} IS NOT NULL),
  (SELECT percentile_cont(0.25) WITHIN GROUP (ORDER BY ${mcol})::float FROM character_point_stats WHERE run_id = ${runId} AND ${mcol} IS NOT NULL),
  (SELECT percentile_cont(0.50) WITHIN GROUP (ORDER BY ${mcol})::float FROM character_point_stats WHERE run_id = ${runId} AND ${mcol} IS NOT NULL),
  (SELECT percentile_cont(0.75) WITHIN GROUP (ORDER BY ${mcol})::float FROM character_point_stats WHERE run_id = ${runId} AND ${mcol} IS NOT NULL),
  (SELECT percentile_cont(0.90) WITHIN GROUP (ORDER BY ${mcol})::float FROM character_point_stats WHERE run_id = ${runId} AND ${mcol} IS NOT NULL)
`),
      )

    }

    for (const s of stats) {
      const mcol = col[s].m
      await tx.execute(
        sql.raw(`
INSERT INTO point_stats_leader (run_id, stat, rank, character_id, value)
SELECT ${runId}::bigint, '${col[s].t}', r, character_id, value FROM (
  SELECT
    character_id,
    ${mcol}::int AS value,
    row_number() OVER (ORDER BY ${mcol} DESC NULLS LAST, character_id) AS r
  FROM character_point_stats
  WHERE run_id = ${runId} AND ${mcol} IS NOT NULL
) t
WHERE t.r <= ${LEADER_TOP_N}
`),
      )
    }

    for (const s of stats) {
      const statKey = col[s].t
      const vcol = valueCol[s]
      const [glow] = await tx
        .select({
          minVal: pointStatsGlobal.minVal,
          maxVal: pointStatsGlobal.maxVal,
          nNonNull: pointStatsGlobal.nNonNull,
        })
        .from(pointStatsGlobal)
        .where(
          and(eq(pointStatsGlobal.runId, runId), eq(pointStatsGlobal.stat, statKey)),
        )
        .limit(1)
      const lo = glow?.minVal
      const hi = glow?.maxVal
      const nn = glow?.nNonNull ?? 0
      if (lo == null || hi == null || nn === 0) continue
      if (lo === hi) {
        await tx.insert(pointStatsHistogram).values({
          runId,
          stat: statKey,
          bucketIndex: 0,
          bucketLo: lo,
          bucketHi: hi,
          count: nn,
        })
        continue
      }
      /** Integer bins covering [lo, hi] inclusive; avoids half-open buckets with span < HIST_BUCKETS (were empty). */
      const nInts = hi - lo + 1
      const bucketWidth = Math.max(1, Math.ceil(nInts / HIST_BUCKETS))
      for (let b = 0; b < HIST_BUCKETS; b++) {
        const bLo = lo + b * bucketWidth
        if (bLo > hi) {
          await tx.insert(pointStatsHistogram).values({
            runId,
            stat: statKey,
            bucketIndex: b,
            bucketLo: bLo,
            bucketHi: bLo,
            count: 0,
          })
          continue
        }
        const bHi = Math.min(hi, bLo + bucketWidth - 1)
        const [r] = await tx
          .select({ c: sql<number>`count(*)::int` })
          .from(characterPointStats)
          .where(
            and(
              eq(characterPointStats.runId, runId),
              isNotNull(vcol),
              gte(vcol, bLo),
              lte(vcol, bHi),
            ),
          )
        await tx.insert(pointStatsHistogram).values({
          runId,
          stat: statKey,
          bucketIndex: b,
          bucketLo: bLo,
          bucketHi: bHi,
          count: Number(r?.c ?? 0),
        })
      }
    }

    return { runId, cohortCount: cohortN }
  })
}
