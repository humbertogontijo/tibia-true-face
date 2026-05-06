import {
  getCharacterNames,
  getLatestPointStatsRunId,
  getPointStatsDistribution,
  getPointStatsFilters,
  getPointStatsLeaders,
  getPointStatsSummary,
  getPointStatWorldsForCharacters,
  getRarityCatalogStats,
  getRarityCatalogItems,
} from '@tibia-true-face/db'
import { pointStatsRun } from '@tibia-true-face/db/schema'
import { POINT_STAT_METRICS, isBazaarVocationSlug, type PointStatMetric } from '@tibia-true-face/shared'
import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { db } from '../lib/db'

export const statisticsRoutes = new Hono()

function isStat(s: string): s is PointStatMetric {
  return (POINT_STAT_METRICS as readonly string[]).includes(s)
}

statisticsRoutes.get('/statistics/summary', async (c) => {
  const runId = await getLatestPointStatsRunId(db)
  if (runId == null) {
    c.header('Cache-Control', 'public, max-age=30')
    return c.json({ error: 'no_point_stats' }, 404)
  }
  const s = await getPointStatsSummary(db, runId)
  if (s == null) return c.json({ error: 'no_point_stats' }, 404)
  c.header('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300')
  return c.json(s)
})

statisticsRoutes.get('/statistics/rarity-catalog', async (c) => {
  const stats = await getRarityCatalogStats(db)
  c.header('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300')
  return c.json(stats)
})

statisticsRoutes.get('/statistics/rarity-catalog-items', async (c) => {
  const payload = await getRarityCatalogItems(db)
  c.header('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300')
  return c.json(payload)
})

statisticsRoutes.get('/statistics/filters', async (c) => {
  const runId = await getLatestPointStatsRunId(db)
  if (runId == null) {
    c.header('Cache-Control', 'public, max-age=30')
    return c.json({ error: 'no_point_stats' }, 404)
  }
  const f = await getPointStatsFilters(db, runId)
  const [r] = await db.select().from(pointStatsRun).where(eq(pointStatsRun.id, runId)).limit(1)
  const asOf = (r?.finishedAt ? new Date(r.finishedAt) : new Date()).toISOString()
  c.header('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300')
  return c.json({
    asOf,
    runId: String(runId),
    worlds: f.worlds,
    vocations: f.vocations,
  })
})

statisticsRoutes.get('/statistics/distribution', async (c) => {
  const statRaw = c.req.query('stat') ?? ''
  if (!isStat(statRaw)) return c.json({ error: 'invalid_stat' }, 400)
  const worldQ = c.req.query('world')?.trim() || null
  const vocationQ = c.req.query('vocation')?.trim() || null
  const runId = await getLatestPointStatsRunId(db)
  if (runId == null) return c.json({ error: 'no_point_stats' }, 404)
  const [r] = await db.select().from(pointStatsRun).where(eq(pointStatsRun.id, runId)).limit(1)
  const asOf = (r?.finishedAt ? new Date(r.finishedAt) : new Date()).toISOString()
  const f = await getPointStatsFilters(db, runId)
  if (worldQ != null && !f.worlds.includes(worldQ)) {
    return c.json({ error: 'invalid_world' }, 400)
  }
  if (
    vocationQ != null &&
    (!isBazaarVocationSlug(vocationQ) || !f.vocations.includes(vocationQ))
  ) {
    return c.json({ error: 'invalid_vocation' }, 400)
  }
  const dist = await getPointStatsDistribution(db, runId, statRaw, worldQ, vocationQ)
  c.header('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300')
  return c.json({
    asOf,
    runId: String(runId),
    stat: statRaw,
    world: worldQ,
    vocation: vocationQ,
    nNonNull: dist.nNonNull,
    buckets: dist.buckets,
  })
})

statisticsRoutes.get('/statistics/leaders', async (c) => {
  const statRaw = c.req.query('stat') ?? ''
  if (!isStat(statRaw)) return c.json({ error: 'invalid_stat' }, 400)
  const worldQ = c.req.query('world')?.trim() || null
  const vocationQ = c.req.query('vocation')?.trim() || null
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit')) || 25))
  const offset = Math.max(0, Math.floor(Number(c.req.query('offset')) || 0))
  const runId = await getLatestPointStatsRunId(db)
  if (runId == null) return c.json({ error: 'no_point_stats' }, 404)
  const [r] = await db.select().from(pointStatsRun).where(eq(pointStatsRun.id, runId)).limit(1)
  const asOf = (r?.finishedAt ? new Date(r.finishedAt) : new Date()).toISOString()

  const f = await getPointStatsFilters(db, runId)
  if (worldQ != null && !f.worlds.includes(worldQ)) {
    return c.json({ error: 'invalid_world' }, 400)
  }
  if (
    vocationQ != null &&
    (!isBazaarVocationSlug(vocationQ) || !f.vocations.includes(vocationQ))
  ) {
    return c.json({ error: 'invalid_vocation' }, 400)
  }

  const { rows, total } = await getPointStatsLeaders(db, {
    runId,
    stat: statRaw,
    limit,
    offset,
    world: worldQ,
    vocation: vocationQ,
  })
  const ids = rows.map((x) => x.id)
  const [names, worlds] = await Promise.all([
    getCharacterNames(db, ids),
    getPointStatWorldsForCharacters(db, runId, ids),
  ])
  const withNames = rows.map((row) => ({
    rank: row.r,
    characterId: row.id,
    name: names.get(String(row.id)) ?? null,
    world: worlds.get(String(row.id)) ?? null,
    value: row.v,
  }))

  c.header('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=120')
  return c.json({
    asOf,
    runId: String(runId),
    stat: statRaw,
    world: worldQ,
    vocation: vocationQ,
    total,
    rows: withNames,
  })
})
