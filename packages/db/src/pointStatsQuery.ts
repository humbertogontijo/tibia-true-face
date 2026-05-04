import { and, count, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import type { Db } from './index'
import { characters, characterPointStats, pointStatsRun, pointStatsGlobal, pointStatsHistogram, pointStatsLeader } from './schema'
import type { BazaarVocationSlug, PointStatMetric } from '@tibia-true-face/shared'
import { bazaarVocationDbValues, bazaarVocationSlugForDbValue } from '@tibia-true-face/shared'
import { snowflakeBigIntToBase64Url } from '@tibia-true-face/shared/snowflakeCodec'

const STAT_METRICS: PointStatMetric[] = [
  'achievement',
  'hunting_task',
  'charm_total',
  'boss',
  'animus',
  'gems',
]

const HIST_BUCKETS = 20

/** Normalize `db.execute` / `sql.raw` results from postgres-js (RowList, array, or `{ rows }`). */
function rowsFromExecuteResult(res: unknown): Record<string, unknown>[] {
  if (Array.isArray(res)) {
    return res as Record<string, unknown>[]
  }
  if (
    res &&
    typeof res === 'object' &&
    'rows' in res &&
    Array.isArray((res as { rows: unknown }).rows)
  ) {
    return (res as { rows: Record<string, unknown>[] }).rows
  }
  if (res && typeof res === 'object' && Symbol.iterator in Object(res)) {
    return [...(res as Iterable<Record<string, unknown>>)]
  }
  return []
}

function numFromPg(raw: unknown): number {
  if (raw == null) return 0
  if (typeof raw === 'bigint') return Number(raw)
  if (typeof raw === 'number') return raw
  if (typeof raw === 'string') return Number(raw || 0)
  return Number(raw)
}

/** Raw `sql.raw` rows expose `bigint`/`string` IDs; snowflake Drizzle paths expect canonical base64url. */
function characterIdWireFromPgRaw(raw: unknown): string {
  const n = typeof raw === 'bigint' ? raw : BigInt(String(raw))
  return snowflakeBigIntToBase64Url(n)
}

function statToColumns(stat: PointStatMetric) {
  const map = {
    achievement: {
      m: characterPointStats.achievementMerged,
      s: characterPointStats.achievementShare,
      t: characterPointStats.achievementTier,
    },
    hunting_task: {
      m: characterPointStats.huntingMerged,
      s: characterPointStats.huntingShare,
      t: characterPointStats.huntingTier,
    },
    charm_total: {
      m: characterPointStats.charmMerged,
      s: characterPointStats.charmShare,
      t: characterPointStats.charmTier,
    },
    boss: { m: characterPointStats.bossMerged, s: characterPointStats.bossShare, t: characterPointStats.bossTier },
    animus: {
      m: characterPointStats.animusMerged,
      s: characterPointStats.animusShare,
      t: characterPointStats.animusTier,
    },
    gems: { m: characterPointStats.gemsMerged, s: characterPointStats.gemsShare, t: characterPointStats.gemsTier },
  } as const
  return map[stat]
}

export async function getLatestPointStatsRunId(db: Db): Promise<number | null> {
  const [r] = await db
    .select({ id: pointStatsRun.id })
    .from(pointStatsRun)
    .orderBy(desc(pointStatsRun.id))
    .limit(1)
  return r?.id ?? null
}

export async function getPointStatSnapshotForCharacter(
  db: Db,
  characterId: string,
): Promise<{
  asOf: string
  runId: string
  data: {
    key: PointStatMetric
    value: number | null
    share: number | null
    tier: string | null
  }[]
} | null> {
  const runId = await getLatestPointStatsRunId(db)
  if (runId == null) return null
  const [r] = await db
    .select()
    .from(pointStatsRun)
    .where(eq(pointStatsRun.id, runId))
    .limit(1)
  if (!r) return null

  const [row] = await db
    .select()
    .from(characterPointStats)
    .where(
      and(
        eq(characterPointStats.runId, runId),
        eq(characterPointStats.characterId, characterId),
      ),
    )
    .limit(1)
  if (!row) return null

  const asOfIso = (r.finishedAt ? new Date(r.finishedAt) : new Date()).toISOString()
  return { asOf: asOfIso, runId: String(runId), data: buildStatDataFromRow(row) }
}

export type PointStatSnapshotData = {
  key: PointStatMetric
  value: number | null
  share: number | null
  tier: string | null
}[]

/** Bazaar list: one query for all character ids on a page. */
export async function getPointStatSnapshotsForCharacterIds(
  db: Db,
  characterIds: string[],
): Promise<Map<string, { asOf: string; runId: string; data: PointStatSnapshotData }>> {
  const out = new Map<
    string,
    { asOf: string; runId: string; data: PointStatSnapshotData }
  >()
  if (characterIds.length === 0) return out
  const runId = await getLatestPointStatsRunId(db)
  if (runId == null) return out
  const [run] = await db
    .select()
    .from(pointStatsRun)
    .where(eq(pointStatsRun.id, runId))
    .limit(1)
  if (!run) return out
  const asOfIso = (run.finishedAt ? new Date(run.finishedAt) : new Date()).toISOString()
  const rows = await db
    .select()
    .from(characterPointStats)
    .where(
      and(
        eq(characterPointStats.runId, runId),
        inArray(
          characterPointStats.characterId,
          characterIds as [string, ...string[]],
        ),
      ),
    )
  for (const row of rows) {
    out.set(String(row.characterId), {
      asOf: asOfIso,
      runId: String(runId),
      data: buildStatDataFromRow(row),
    })
  }
  return out
}

function buildStatDataFromRow(row: typeof characterPointStats.$inferSelect): PointStatSnapshotData {
  return STAT_METRICS.map((k) => {
    if (k === 'achievement') {
      return {
        key: k,
        value: row.achievementMerged,
        share: row.achievementShare,
        tier: row.achievementTier,
      }
    }
    if (k === 'hunting_task') {
      return { key: k, value: row.huntingMerged, share: row.huntingShare, tier: row.huntingTier }
    }
    if (k === 'charm_total') {
      return { key: k, value: row.charmMerged, share: row.charmShare, tier: row.charmTier }
    }
    if (k === 'boss') {
      return { key: k, value: row.bossMerged, share: row.bossShare, tier: row.bossTier }
    }
    if (k === 'animus') {
      return { key: k, value: row.animusMerged, share: row.animusShare, tier: row.animusTier }
    }
    return { key: k, value: row.gemsMerged, share: row.gemsShare, tier: row.gemsTier }
  })
}

export type PointStatsSummaryRow = {
  key: PointStatMetric
  nNonNull: number
  min: number | null
  max: number | null
  p25: number | null
  p50: number | null
  p75: number | null
  p90: number | null
}

export async function getPointStatsSummary(
  db: Db,
  runId: number,
): Promise<{
  asOf: string
  runId: string
  cohortCount: number
  stats: PointStatsSummaryRow[]
} | null> {
  const [run] = await db
    .select()
    .from(pointStatsRun)
    .where(eq(pointStatsRun.id, runId))
    .limit(1)
  if (!run) return null
  const globals = await db
    .select()
    .from(pointStatsGlobal)
    .where(eq(pointStatsGlobal.runId, runId))
  const map = new Map(globals.map((g) => [g.stat as PointStatMetric, g] as const))
  const stats: PointStatsSummaryRow[] = STAT_METRICS.map((k) => {
    const g = map.get(k)
    return {
      key: k,
      nNonNull: g?.nNonNull ?? 0,
      min: g?.minVal ?? null,
      max: g?.maxVal ?? null,
      p25: g?.p25 ?? null,
      p50: g?.p50 ?? null,
      p75: g?.p75 ?? null,
      p90: g?.p90 ?? null,
    }
  })
  return {
    asOf: (run.finishedAt ?? new Date()).toISOString(),
    runId: String(runId),
    cohortCount: run.cohortCount,
    stats,
  }
}

export async function getPointStatsFilters(db: Db, runId: number) {
  const rows = await db
    .select({
      w: characterPointStats.worldMerged,
      v: characterPointStats.vocationMerged,
    })
    .from(characterPointStats)
    .where(eq(characterPointStats.runId, runId))
  const worlds = [...new Set(rows.map((r) => r.w).filter((x): x is string => Boolean(x)))].sort(
    (a, b) => a.localeCompare(b),
  )
  const vocationSlugSet = new Set<BazaarVocationSlug>()
  for (const r of rows) {
    const v = r.v?.trim()
    if (!v) continue
    const slug = bazaarVocationSlugForDbValue(v)
    if (slug) vocationSlugSet.add(slug)
  }
  const vocations = [...vocationSlugSet].sort((a, b) => a.localeCompare(b))
  return { worlds, vocations }
}

export async function getPointStatsDistribution(
  db: Db,
  runId: number,
  stat: PointStatMetric,
  world: string | null,
  vocation: BazaarVocationSlug | null,
) {
  if (world == null && vocation == null) {
    const h = await db
      .select()
      .from(pointStatsHistogram)
      .where(
        and(eq(pointStatsHistogram.runId, runId), eq(pointStatsHistogram.stat, stat)),
      )
      .orderBy(pointStatsHistogram.bucketIndex)
    const [g] = await db
      .select()
      .from(pointStatsGlobal)
      .where(and(eq(pointStatsGlobal.runId, runId), eq(pointStatsGlobal.stat, stat)))
      .limit(1)
    return {
      nNonNull: g?.nNonNull ?? 0,
      buckets: h.map((b) => ({
        lo: b.bucketLo,
        hi: b.bucketHi,
        count: b.count,
      })),
    }
  }

  const { m: mcol } = statToColumns(stat)
  const cond = [eq(characterPointStats.runId, runId), isNotNull(mcol)]
  if (world != null) {
    cond.push(eq(characterPointStats.worldMerged, world))
  }
  if (vocation != null) {
    cond.push(
      inArray(characterPointStats.vocationMerged, [...bazaarVocationDbValues(vocation)]),
    )
  }
  const whereC = and(...cond)
  const [nRow] = await db.select({ c: count() }).from(characterPointStats).where(whereC)
  const n = Number(nRow?.c ?? 0)
  if (n === 0) {
    return { nNonNull: 0, buckets: [] as { lo: number; hi: number; count: number }[] }
  }
  const [loRow] = await db
    .select({ m: sql<number | null>`min(${mcol})::int` })
    .from(characterPointStats)
    .where(whereC)
  const [hiRow] = await db
    .select({ m: sql<number | null>`max(${mcol})::int` })
    .from(characterPointStats)
    .where(whereC)
  const lo = loRow?.m
  const hi = hiRow?.m
  if (lo == null || hi == null) {
    return { nNonNull: n, buckets: [] as { lo: number; hi: number; count: number }[] }
  }
  if (lo === hi) {
    return {
      nNonNull: n,
      buckets: [{ lo, hi, count: n }],
    }
  }
  const nInts = hi - lo + 1
  const width = Math.max(1, Math.ceil(nInts / HIST_BUCKETS))
  const buckets: { lo: number; hi: number; count: number }[] = []
  for (let b = 0; b < HIST_BUCKETS; b++) {
    const bLo = lo + b * width
    if (bLo > hi) {
      buckets.push({ lo: bLo, hi: bLo, count: 0 })
      continue
    }
    const bHi = Math.min(hi, bLo + width - 1)
    const [cRow] = await db
      .select({ c: count() })
      .from(characterPointStats)
      .where(and(whereC, sql`${mcol} >= ${bLo}`, sql`${mcol} <= ${bHi}`))
    buckets.push({
      lo: bLo,
      hi: bHi,
      count: Number(cRow?.c ?? 0),
    })
  }
  return { nNonNull: n, buckets }
}

export async function getPointStatsLeaders(
  db: Db,
  args: {
    runId: number
    stat: PointStatMetric
    limit: number
    offset: number
    world: string | null
    vocation: BazaarVocationSlug | null
  },
) {
  if (args.world == null && args.vocation == null) {
    const list = await db
      .select({
        r: pointStatsLeader.rank,
        id: pointStatsLeader.characterId,
        v: pointStatsLeader.value,
      })
      .from(pointStatsLeader)
      .where(
        and(
          eq(pointStatsLeader.runId, args.runId),
          eq(pointStatsLeader.stat, args.stat),
        ),
      )
      .orderBy(pointStatsLeader.rank)
      .limit(args.limit)
      .offset(args.offset)
    const [trow] = await db
      .select({ c: count() })
      .from(pointStatsLeader)
      .where(
        and(
          eq(pointStatsLeader.runId, args.runId),
          eq(pointStatsLeader.stat, args.stat),
        ),
      )
    return {
      rows: list,
      total: Number(trow?.c ?? 0),
    }
  }

  const mname = {
    achievement: 'achievement_merged' as const,
    hunting_task: 'hunting_merged' as const,
    charm_total: 'charm_merged' as const,
    boss: 'boss_merged' as const,
    animus: 'animus_merged' as const,
    gems: 'gems_merged' as const,
  }[args.stat]
  const esc = (s: string) => s.replaceAll("'", "''")
  const cond: string[] = [
    `run_id = ${args.runId}`,
    `${mname} IS NOT NULL`,
  ]
  if (args.world != null) {
    cond.push(`world_merged = '${esc(args.world)}'`)
  }
  if (args.vocation != null) {
    const vals = [...bazaarVocationDbValues(args.vocation)]
    cond.push(`vocation_merged IN (${vals.map((v) => `'${esc(v)}'`).join(', ')})`)
  }
  const whereSql = cond.join(' AND ')

  const countRes = await db.execute(
    sql.raw(
      `SELECT count(*)::int AS c FROM character_point_stats WHERE ${whereSql}`,
    ),
  )
  const total = numFromPg(rowsFromExecuteResult(countRes)[0]?.c)

  const pageRes = await db.execute(
    sql.raw(
      `SELECT r, character_id, value FROM (
         SELECT
           row_number() OVER (ORDER BY ${mname} DESC NULLS LAST, character_id) AS r,
           character_id,
           ${mname}::int AS value
         FROM character_point_stats
         WHERE ${whereSql}
       ) x
       WHERE x.r > ${args.offset} AND x.r <= ${args.offset + args.limit}
       ORDER BY x.r`,
    ),
  )

  const pageRows = rowsFromExecuteResult(pageRes)
  return {
    rows: pageRows.map((row) => ({
      r: numFromPg(row.r),
      id: characterIdWireFromPgRaw(row.character_id),
      v:
        row.value === null || row.value === undefined
          ? null
          : typeof row.value === 'number'
            ? row.value
            : Number(row.value),
    })),
    total,
  }
}

export async function getPointStatWorldsForCharacters(
  db: Db,
  runId: number,
  characterIds: string[],
): Promise<Map<string, string | null>> {
  const m = new Map<string, string | null>()
  if (characterIds.length === 0) return m
  const rows = await db
    .select({
      id: characterPointStats.characterId,
      w: characterPointStats.worldMerged,
    })
    .from(characterPointStats)
    .where(
      and(
        eq(characterPointStats.runId, runId),
        inArray(
          characterPointStats.characterId,
          characterIds as [string, ...string[]],
        ),
      ),
    )
  for (const r of rows) {
    m.set(String(r.id), r.w ?? null)
  }
  return m
}

/**
 * Resolves `characters.name` for leader rows (avoids N+1 in route).
 */
export async function getCharacterNames(
  db: Db,
  ids: string[],
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const rows = await db
    .select({ id: characters.id, name: characters.name })
    .from(characters)
    .where(
      inArray(
        characters.id,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ids as [string, ...string[]],
      ),
    )
  const m = new Map<string, string>()
  for (const r of rows) {
    m.set(String(r.id), r.name)
  }
  return m
}
