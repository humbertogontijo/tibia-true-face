import { z } from 'zod'
import type { PointStatMetric, PointStatRarityTier } from '../pointStats'
import { type BazaarVocationSlug, isBazaarVocationSlug } from '../bazaarVocationFilter'

const tierSchema = z.custom<PointStatRarityTier>(
  (v): v is PointStatRarityTier =>
    v === 'mythic' ||
    v === 'rare' ||
    v === 'uncommon' ||
    v === 'common' ||
    v === 'floor',
)

const statKeySchema: z.ZodType<PointStatMetric> = z.union([
  z.literal('achievement'),
  z.literal('hunting_task'),
  z.literal('charm_total'),
  z.literal('boss'),
  z.literal('animus'),
  z.literal('gems'),
])

/** Query/response vocation filter slug (Knight + Elite Knight, …). */
const pointStatsVocationSlugSchema = z.custom<BazaarVocationSlug>(
  (val): val is BazaarVocationSlug => typeof val === 'string' && isBazaarVocationSlug(val),
)

const oneStat = z
  .object({
    value: z.number().nullable(),
    share: z.number().nullable(),
    tier: tierSchema.nullable(),
  })
  .strict()

/** Included on GET /characters/:id and optional bazaar list extras when a snapshot row exists. */
export const publicPointStatSnapshotSchema = z
  .object({
    asOf: z.string(),
    runId: z.string(),
    achievement: oneStat.optional(),
    hunting_task: oneStat.optional(),
    charm_total: oneStat.optional(),
    boss: oneStat.optional(),
    animus: oneStat.optional(),
    gems: oneStat.optional(),
  })
  .strict()

export type PublicPointStatSnapshot = z.infer<typeof publicPointStatSnapshotSchema>

type StatRow = {
  key: PointStatMetric
  value: number | null
  share: number | null
  tier: string | null
}

/** Map DB `data[]` into the public snapshot object (omit keys with all-null). */
export function toPublicPointStatSnapshot(snap: {
  asOf: string
  runId: string
  data: StatRow[]
}): PublicPointStatSnapshot {
  const base = { asOf: snap.asOf, runId: snap.runId }
  const out: Record<string, unknown> = { ...base }
  for (const row of snap.data) {
    const has = row.value != null || row.share != null || row.tier != null
    if (!has) continue
    out[row.key] = {
      value: row.value,
      share: row.share,
      tier: row.tier as PointStatRarityTier | null,
    }
  }
  return out as PublicPointStatSnapshot
}

export const pointStatsSummarySchema = z
  .object({
    asOf: z.string(),
    runId: z.string(),
    cohortCount: z.number().int().nonnegative(),
    stats: z.array(
      z.object({
        key: statKeySchema,
        nNonNull: z.number().int().nonnegative(),
        min: z.number().nullable(),
        max: z.number().nullable(),
        p25: z.number().nullable().optional(),
        p50: z.number().nullable().optional(),
        p75: z.number().nullable().optional(),
        p90: z.number().nullable().optional(),
      }),
    ),
  })
  .strict()

export type PublicPointStatsSummary = z.infer<typeof pointStatsSummarySchema>

export const pointStatsLeadersResponseSchema = z
  .object({
    asOf: z.string(),
    runId: z.string(),
    stat: statKeySchema,
    world: z.string().nullable().optional(),
    vocation: pointStatsVocationSlugSchema.nullish(),
    total: z.number().int().nonnegative(),
    rows: z.array(
      z
        .object({
          rank: z.number().int().positive(),
          characterId: z.string().optional(),
          name: z.string().nullable().optional(),
          world: z.string().nullable().optional(),
          value: z.number().nullable(),
        })
        .strict(),
    ),
  })
  .strict()

export type PublicPointStatsLeadersResponse = z.infer<typeof pointStatsLeadersResponseSchema>

export const pointStatsDistributionResponseSchema = z
  .object({
    asOf: z.string(),
    runId: z.string(),
    stat: statKeySchema,
    world: z.string().nullable().optional(),
    vocation: pointStatsVocationSlugSchema.nullish(),
    nNonNull: z.number().int().nonnegative(),
    buckets: z.array(
      z
        .object({
          lo: z.number().nullable().optional(),
          hi: z.number().nullable().optional(),
          count: z.number().int().nonnegative(),
        })
        .strict(),
    ),
  })
  .strict()

export type PublicPointStatsDistributionResponse = z.infer<typeof pointStatsDistributionResponseSchema>

export const pointStatsFiltersResponseSchema = z
  .object({
    asOf: z.string(),
    runId: z.string(),
    worlds: z.array(z.string()),
    vocations: z.array(pointStatsVocationSlugSchema),
  })
  .strict()
