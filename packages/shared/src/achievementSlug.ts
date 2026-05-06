/**
 * TibiaWiki achievement `name` sometimes includes a trailing ` (Achievement)`.
 * Strip for catalog display and pass the result to {@link achievementSlugForStorage} — the slug
 * helpers themselves do not apply this rule.
 */
export function normalizeAchievementTitleForSlug(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .trim()
    .replace(/\s+\(achievement\)$/i, '')
    .trim()
}

/** Human-readable achievement title → URL-ish slug (before storage normalization). */
export function achievementTextToSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
}

/** B-tree unique indexes must stay small; cap slug length and disambiguate with a hash. */
const ACHIEVEMENT_SLUG_MAX_LEN = 200

function djb2Hash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) {
    h = (h * 33) ^ s.charCodeAt(i)
  }
  return (h >>> 0).toString(36).padStart(8, '0').slice(0, 8)
}

/** Normalize an already slug-shaped string for storage (length cap). */
export function normalizeStorageSlug(slug: string): string {
  const base = slug.trim()
  if (!base) return ''
  if (base.length <= ACHIEVEMENT_SLUG_MAX_LEN) return base
  const h = djb2Hash(base)
  return `${base.slice(0, ACHIEVEMENT_SLUG_MAX_LEN - 9)}_${h}`
}

/** Slug from human-readable achievement title, safe for DB indexes. */
export function achievementSlugForStorage(title: string): string {
  return normalizeStorageSlug(achievementTextToSlug(title))
}
