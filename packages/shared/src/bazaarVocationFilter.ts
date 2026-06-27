/** URL/API `vocation` param when filtering bazaar by base vocation (matches promoted names from Tibia). */
export const BAZAAR_VOCATION_SLUGS = [
  'druid',
  'knight',
  'paladin',
  'sorcerer',
  'monk',
  /** Tibia “no vocation” row (explicit, not missing). */
  'none',
] as const

export type BazaarVocationSlug = (typeof BAZAAR_VOCATION_SLUGS)[number]

const slugSet = new Set<string>(BAZAAR_VOCATION_SLUGS)

export function isBazaarVocationSlug(s: string): s is BazaarVocationSlug {
  return slugSet.has(s)
}

/**
 * Map a Tibia vocation string (`characters.vocation` / merged profile) to a bazaar/statistics
 * filter slug, or null if it does not match a known pairing.
 */
export function bazaarVocationSlugForDbValue(vocation: string): BazaarVocationSlug | null {
  const v = vocation.trim()
  for (const slug of BAZAAR_VOCATION_SLUGS) {
    const vals = bazaarVocationDbValues(slug)
    if ((vals as readonly string[]).includes(v)) return slug
  }
  return null
}

/** Exact `characters.vocation` values to include for each filter slug. */
export function bazaarVocationDbValues(slug: BazaarVocationSlug): readonly string[] {
  switch (slug) {
    case 'druid':
      return ['Druid', 'Elder Druid']
    case 'knight':
      return ['Knight', 'Elite Knight']
    case 'paladin':
      return ['Paladin', 'Royal Paladin']
    case 'sorcerer':
      return ['Sorcerer', 'Master Sorcerer']
    case 'monk':
      return ['Monk', 'Exalted Monk']
    case 'none':
      return ['none', 'None']
  }
}

/** Comma-separated vocation slugs (`druid,knight`). */
export function parseBazaarVocationSlugList(raw: string | undefined): BazaarVocationSlug[] {
  if (!raw?.trim()) return []
  const out: BazaarVocationSlug[] = []
  const seen = new Set<string>()
  for (const part of raw.split(',')) {
    const t = part.trim()
    if (isBazaarVocationSlug(t) && !seen.has(t)) {
      seen.add(t)
      out.push(t)
    }
  }
  return out
}

export const bazaarVocationFilterOptions: { value: BazaarVocationSlug; label: string }[] = [
  { value: 'druid', label: 'Druid' },
  { value: 'knight', label: 'Knight' },
  { value: 'paladin', label: 'Paladin' },
  { value: 'sorcerer', label: 'Sorcerer' },
  { value: 'monk', label: 'Monk' },
  { value: 'none', label: 'None' },
]
