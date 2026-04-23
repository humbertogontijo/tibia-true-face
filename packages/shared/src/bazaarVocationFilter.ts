/** URL/API `vocation` param when filtering bazaar by base vocation (matches promoted names from Tibia). */
export const BAZAAR_VOCATION_SLUGS = [
  'druid',
  'knight',
  'paladin',
  'sorcerer',
  'monk',
] as const

export type BazaarVocationSlug = (typeof BAZAAR_VOCATION_SLUGS)[number]

const slugSet = new Set<string>(BAZAAR_VOCATION_SLUGS)

export function isBazaarVocationSlug(s: string): s is BazaarVocationSlug {
  return slugSet.has(s)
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
  }
}

export const bazaarVocationFilterOptions: { value: BazaarVocationSlug; label: string }[] = [
  { value: 'druid', label: 'Druid (Druid and Elder Druid)' },
  { value: 'knight', label: 'Knight (Knight and Elite Knight)' },
  { value: 'paladin', label: 'Paladin (Paladin and Royal Paladin)' },
  { value: 'sorcerer', label: 'Sorcerer (Sorcerer and Master Sorcerer)' },
  { value: 'monk', label: 'Monk (Monk and Exalted Monk)' },
]
