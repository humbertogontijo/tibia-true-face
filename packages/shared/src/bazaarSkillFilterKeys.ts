/** Skill keys stored in `characters.skills` JSON (bazaar parser / Tibia layout). */
export const BAZAAR_SKILL_FILTER_KEYS = [
  'axe',
  'club',
  'distance',
  'fishing',
  'fist',
  'magic',
  'shielding',
  'sword',
] as const

export type BazaarSkillFilterKey = (typeof BAZAAR_SKILL_FILTER_KEYS)[number]

const keySet = new Set<string>(BAZAAR_SKILL_FILTER_KEYS)

export function isBazaarSkillFilterKey(s: string): s is BazaarSkillFilterKey {
  return keySet.has(s)
}
