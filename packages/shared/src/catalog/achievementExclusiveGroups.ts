import { achievementSlugForStorage } from '../achievementSlug'
import { resolveAchievementCatalogEntryById } from './achievementCatalogLookup'
import type { PublicWikiCatalog } from './wikiCatalogTypes'

/**
 * Mutually exclusive Tibia achievements (owning one forecloses the rest in the group).
 * Curated from community-maintained lists — TibiaWiki has no structured exclusivity field.
 *
 * @see https://www.tibiaqa.com/2240/which-achievements-are-mutually-exclusive-impossible-obtain-together
 */
export type AchievementExclusiveGroup = {
  id: string
  label: string
  slugs: readonly string[]
}

export const ACHIEVEMENT_EXCLUSIVE_GROUPS: readonly AchievementExclusiveGroup[] = [
  {
    id: 'djinn_faction',
    label: 'Djinn faction (Efreet / Marid)',
    slugs: ['efreet_ally', 'marid_ally'],
  },
  {
    id: 'yalahari_alignment',
    label: 'Yalahari alignment (Power / Wisdom)',
    slugs: ['yalahari_of_power', 'yalahari_of_wisdom'],
  },
  {
    id: 'secret_service_agency',
    label: 'Secret Service agency (CGB / TBI / AVIN)',
    slugs: ['top_cgb_agent', 'top_tbi_agent', 'top_avin_agent'],
  },
  {
    id: 'dreamers_challenge_enlistment',
    label: "Dreamer's Challenge enlistment (The Dream Master / The Bone Master)",
    slugs: ['nightmare_knight', 'bone_brother'],
  },
  {
    id: 'dreamers_challenge_outfit_addons',
    label: "Dreamer's Challenge outfit addons (Nightmare / Brotherhood of Bones)",
    slugs: ['nightmare_walker', 'skull_and_bones'],
  },
  {
    id: 'dreamers_challenge_final_rank',
    label: "Dreamer's Challenge final rank (Lord Protector / Dread Lord)",
    slugs: ['lord_protector', 'dread_lord'],
  },
  {
    id: 'in_service_of_yalahar',
    label: 'In Service of Yalahar final choice (Azerus / Palimuth / Turncoat)',
    slugs: ['follower_of_azerus', 'follower_of_palimuth', 'turncoat'],
  },
  {
    id: 'jack_to_the_future',
    label: "Truth Be Told / You Don't Know Jack",
    slugs: ['truth_be_told', 'you_dont_know_jack'],
  },
] as const

export type AchievementAvailability =
  | 'unlocked'
  | 'available'
  | 'blocked'
  | 'seasonal'
  | 'mwc_inactive'
  | 'mwc_unknown'

export type AchievementExclusiveGroupIndex = {
  slugToGroupId: ReadonlyMap<string, string>
  groupsById: ReadonlyMap<string, readonly string[]>
}

let cachedIndex: AchievementExclusiveGroupIndex | null = null

/** Normalize group slug entries once (titles → storage slugs). */
export function buildAchievementExclusiveGroupIndex(): AchievementExclusiveGroupIndex {
  if (cachedIndex) return cachedIndex
  const slugToGroupId = new Map<string, string>()
  const groupsById = new Map<string, readonly string[]>()
  for (const group of ACHIEVEMENT_EXCLUSIVE_GROUPS) {
    const slugs = [...new Set(group.slugs.map((s) => achievementSlugForStorage(s)).filter(Boolean))]
    groupsById.set(group.id, slugs)
    for (const slug of slugs) {
      slugToGroupId.set(slug, group.id)
    }
  }
  cachedIndex = { slugToGroupId, groupsById }
  return cachedIndex
}

export function exclusiveGroupIdForAchievementSlug(slug: string): string | null {
  const canonical = achievementSlugForStorage(slug)
  return buildAchievementExclusiveGroupIndex().slugToGroupId.get(canonical) ?? null
}

export function slugsInSameExclusiveGroup(slug: string): readonly string[] {
  const groupId = exclusiveGroupIdForAchievementSlug(slug)
  if (!groupId) return []
  return buildAchievementExclusiveGroupIndex().groupsById.get(groupId) ?? []
}

/**
 * Whether `slug` is still obtainable given owned achievements (curated exclusivity only).
 * - unlocked: already owned
 * - blocked: missing and another achievement from the same exclusive group is owned
 * - available: missing and not foreclosed by an exclusive group
 */
export function achievementAvailabilityForSlug(
  ownedSlugs: ReadonlySet<string> | Iterable<string>,
  slug: string,
): AchievementAvailability {
  const canonical = achievementSlugForStorage(slug)
  const owned = ownedSlugs instanceof Set ? ownedSlugs : new Set(ownedSlugs)
  if (owned.has(canonical)) return 'unlocked'

  const groupId = exclusiveGroupIdForAchievementSlug(canonical)
  if (!groupId) return 'available'

  const groupSlugs = buildAchievementExclusiveGroupIndex().groupsById.get(groupId) ?? []
  for (const peer of groupSlugs) {
    if (peer !== canonical && owned.has(peer)) return 'blocked'
  }
  return 'available'
}

function ownedSlugsFromAchievementIds(
  ownedIds: ReadonlySet<string> | Iterable<string>,
  catalog: PublicWikiCatalog | null,
): Set<string> {
  const owned = ownedIds instanceof Set ? ownedIds : new Set(ownedIds)
  const out = new Set<string>()
  for (const id of owned) {
    const slug = resolveAchievementCatalogEntryById(catalog, id)?.slug
    if (slug) out.add(achievementSlugForStorage(slug))
  }
  return out
}

/** Whether `achievementId` is still obtainable given owned Tibia client achievement ids. */
export function achievementAvailabilityForId(
  ownedIds: ReadonlySet<string> | Iterable<string>,
  achievementId: string,
  catalog: PublicWikiCatalog | null,
): AchievementAvailability {
  const owned = ownedIds instanceof Set ? ownedIds : new Set(ownedIds)
  if (owned.has(achievementId)) return 'unlocked'
  const slug = resolveAchievementCatalogEntryById(catalog, achievementId)?.slug
  if (!slug) return 'available'
  return achievementAvailabilityForSlug(ownedSlugsFromAchievementIds(owned, catalog), slug)
}

export function achievementAvailabilityBySlug(
  ownedSlugs: ReadonlySet<string> | Iterable<string>,
  slugs: readonly string[],
): Map<string, AchievementAvailability> {
  const owned = ownedSlugs instanceof Set ? ownedSlugs : new Set(ownedSlugs)
  const out = new Map<string, AchievementAvailability>()
  for (const slug of slugs) {
    out.set(slug, achievementAvailabilityForSlug(owned, slug))
  }
  return out
}
