import { resolveAchievementCatalogEntryById } from './achievementCatalogLookup'
import {
  observerTitleForQuestSlug,
  type AchievementQuestLinkMaps,
} from './achievementQuestLinks'
import {
  achievementAvailabilityForId,
  type AchievementAvailability,
} from './achievementExclusiveGroups'
import { questSeasonality, toIsoDateOnly } from './questSeasonality'
import type { PublicWikiCatalog, QuestCatalogEntry } from './wikiCatalogTypes'

export type AchievementAvailabilityContext = {
  catalog: PublicWikiCatalog | null
  questLinks: AchievementQuestLinkMaps | null
  /** Active observer MWC titles for the subject's world (lowercase). */
  activeMwcTitlesLower?: ReadonlySet<string> | null
  /** Subject game world; required for MWC checks. */
  world?: string | null
  now?: Date
}

export type AchievementAvailabilityDetail = {
  availability: AchievementAvailability
  availableFrom: string | null
  availableUntil: string | null
  linkedQuestSlugs: readonly string[]
  mwcTitle: string | null
  questTimeRaw: string | null
}

function questBySlug(catalog: PublicWikiCatalog): Map<string, QuestCatalogEntry> {
  return new Map(catalog.quests.map((q) => [q.slug, q]))
}

function linkedQuestsForAchievementId(
  achievementId: string,
  ctx: AchievementAvailabilityContext,
): readonly string[] {
  return ctx.questLinks?.achievementIdToQuestSlugs.get(achievementId) ?? []
}

function worstSeasonalAmongQuests(
  quests: readonly QuestCatalogEntry[],
  now: Date,
): { inactive: boolean; availableFrom: Date | null; availableUntil: Date | null; timeRaw: string | null } {
  const gated = quests.filter((q) => q.time?.trim())
  if (gated.length === 0) {
    return { inactive: false, availableFrom: null, availableUntil: null, timeRaw: null }
  }

  let anyActive = false
  let availableFrom: Date | null = null
  let availableUntil: Date | null = null
  let timeRaw: string | null = null

  for (const q of gated) {
    const s = questSeasonality(q, now)
    if (s.activeNow) {
      anyActive = true
      if (s.availableUntil && (!availableUntil || s.availableUntil < availableUntil)) {
        availableUntil = s.availableUntil
      }
      continue
    }
    if (!s.unparsed) {
      timeRaw = q.time ?? timeRaw
      if (s.availableFrom && (!availableFrom || s.availableFrom < availableFrom)) {
        availableFrom = s.availableFrom
      }
    }
  }

  return {
    inactive: !anyActive,
    availableFrom,
    availableUntil,
    timeRaw,
  }
}

function mwcInactiveForQuests(
  linkedSlugs: readonly string[],
  bySlug: Map<string, QuestCatalogEntry>,
  ctx: AchievementAvailabilityContext,
): { inactive: boolean; unknown: boolean; mwcTitle: string | null } {
  const world = ctx.world?.trim()
  if (!world) {
    return { inactive: false, unknown: false, mwcTitle: null }
  }

  const mwcSlugs = linkedSlugs.filter((slug) => {
    const q = bySlug.get(slug)
    return q?.type?.trim().toLowerCase() === 'mwc'
  })
  if (mwcSlugs.length === 0) {
    return { inactive: false, unknown: false, mwcTitle: null }
  }

  if (ctx.activeMwcTitlesLower == null) {
    return { inactive: false, unknown: true, mwcTitle: null }
  }

  for (const slug of mwcSlugs) {
    const title = observerTitleForQuestSlug(slug, ctx.catalog ?? { quests: [...bySlug.values()] })
    if (!title) continue
    if (!ctx.activeMwcTitlesLower.has(title.toLowerCase())) {
      return { inactive: true, unknown: false, mwcTitle: title }
    }
  }

  return { inactive: false, unknown: false, mwcTitle: null }
}

/** Full availability for one achievement id (exclusive → seasonal → mwc → available). */
export function achievementAvailabilityDetailForId(
  ownedIds: ReadonlySet<string> | Iterable<string>,
  achievementId: string,
  ctx: AchievementAvailabilityContext,
): AchievementAvailabilityDetail {
  const linkedQuestSlugs = linkedQuestsForAchievementId(achievementId, ctx)
  const empty: AchievementAvailabilityDetail = {
    availability: achievementAvailabilityForId(ownedIds, achievementId, ctx.catalog),
    availableFrom: null,
    availableUntil: null,
    linkedQuestSlugs,
    mwcTitle: null,
    questTimeRaw: null,
  }

  if (empty.availability === 'unlocked') {
    return { ...empty, availability: 'unlocked' }
  }

  if (empty.availability === 'blocked') {
    return { ...empty, availability: 'blocked' }
  }

  const catalog = ctx.catalog
  if (!catalog?.quests.length) {
    return { ...empty, availability: 'available' }
  }

  const bySlug = questBySlug(catalog)
  const linkedQuests = linkedQuestSlugs
    .map((s) => bySlug.get(s))
    .filter((q): q is QuestCatalogEntry => q != null)

  const now = ctx.now ?? new Date()
  const seasonal = worstSeasonalAmongQuests(linkedQuests, now)
  if (seasonal.inactive) {
    return {
      availability: 'seasonal',
      availableFrom: toIsoDateOnly(seasonal.availableFrom),
      availableUntil: toIsoDateOnly(seasonal.availableUntil),
      linkedQuestSlugs,
      mwcTitle: null,
      questTimeRaw: seasonal.timeRaw,
    }
  }

  const mwc = mwcInactiveForQuests(linkedQuestSlugs, bySlug, ctx)
  if (mwc.unknown) {
    return {
      availability: 'mwc_unknown',
      availableFrom: null,
      availableUntil: null,
      linkedQuestSlugs,
      mwcTitle: null,
      questTimeRaw: null,
    }
  }
  if (mwc.inactive) {
    return {
      availability: 'mwc_inactive',
      availableFrom: null,
      availableUntil: null,
      linkedQuestSlugs,
      mwcTitle: mwc.mwcTitle,
      questTimeRaw: null,
    }
  }

  return {
    availability: 'available',
    availableFrom: null,
    availableUntil: toIsoDateOnly(seasonal.availableUntil),
    linkedQuestSlugs,
    mwcTitle: null,
    questTimeRaw: linkedQuests.find((q) => q.time)?.time ?? null,
  }
}

export function achievementSlugForId(
  catalog: PublicWikiCatalog | null,
  achievementId: string,
): string | null {
  return resolveAchievementCatalogEntryById(catalog, achievementId)?.slug ?? null
}
