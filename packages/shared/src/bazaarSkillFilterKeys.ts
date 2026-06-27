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

/** Comma-separated skill keys (`magic,sword`). */
export function parseBazaarSkillFilterKeyList(raw: string | undefined): BazaarSkillFilterKey[] {
  if (!raw?.trim()) return []
  const out: BazaarSkillFilterKey[] = []
  const seen = new Set<string>()
  for (const part of raw.split(',')) {
    const t = part.trim()
    if (isBazaarSkillFilterKey(t) && !seen.has(t)) {
      seen.add(t)
      out.push(t)
    }
  }
  return out
}
