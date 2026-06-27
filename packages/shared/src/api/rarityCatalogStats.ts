import { z } from 'zod'

const rarityCatalogBandsSchema = z
  .object({
    mythic: z.number().int().nonnegative(),
    rare: z.number().int().nonnegative(),
    uncommon: z.number().int().nonnegative(),
    wider: z.number().int().nonnegative(),
  })
  .strict()

const rarityCatalogMetricStatsSchema = z
  .object({
    entries: z.number().int().nonnegative(),
    bands: rarityCatalogBandsSchema,
  })
  .strict()

export const rarityCatalogStatsResponseSchema = z
  .object({
    totalCharacters: z.number().int().nonnegative(),
    totalEntries: z.number().int().nonnegative(),
    byMetric: z
      .object({
        achievement: rarityCatalogMetricStatsSchema,
        bestiary: rarityCatalogMetricStatsSchema,
        bosstiary: rarityCatalogMetricStatsSchema,
        quest: rarityCatalogMetricStatsSchema,
        item: rarityCatalogMetricStatsSchema,
        outfit: rarityCatalogMetricStatsSchema,
        mount: rarityCatalogMetricStatsSchema,
      })
      .strict(),
  })
  .strict()

export type PublicRarityCatalogStats = z.infer<typeof rarityCatalogStatsResponseSchema>

const rarityCatalogDiscreteBandSchema = z.enum(['mythic', 'rare', 'uncommon', 'wider'])

const rarityCatalogItemRowSchema = z
  .object({
    slug: z.string(),
    populationPct: z.number(),
    band: rarityCatalogDiscreteBandSchema,
    name: z.string().optional(),
  })
  .strict()

const rarityCatalogItemsByMetricSchema = z
  .object({
    achievement: z.array(rarityCatalogItemRowSchema),
    bestiary: z.array(rarityCatalogItemRowSchema),
    bosstiary: z.array(rarityCatalogItemRowSchema),
    quest: z.array(rarityCatalogItemRowSchema),
    item: z.array(rarityCatalogItemRowSchema),
    outfit: z.array(rarityCatalogItemRowSchema),
    mount: z.array(rarityCatalogItemRowSchema),
  })
  .strict()

export const rarityCatalogItemsResponseSchema = z
  .object({
    totalCharacters: z.number().int().nonnegative(),
    byMetric: rarityCatalogItemsByMetricSchema,
  })
  .strict()

export type PublicRarityCatalogItems = z.infer<typeof rarityCatalogItemsResponseSchema>
