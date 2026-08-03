/** Client-safe daily boost DTO (mirrors API / server cache). */

export type BoostedEntityDto = {
  name: string
  fileName: string | null
}

export type DailyBoostsDto = {
  boostedCreature: BoostedEntityDto | null
  boostedBoss: BoostedEntityDto | null
  observedAt: string | null
}

const TIBIA_HEADER = 'https://static.tibia.com/images/global/header'

/** Official Tibia pedestal under header monsters. */
export const BOOSTED_PEDESTAL_URL = `${TIBIA_HEADER}/pedestal.gif`

/** Header monster sprite from Observer `fileName` (e.g. `rat.gif`). */
export function boostedMonsterUrl(fileName: string): string {
  const base = fileName.trim().replace(/^\/+/, '')
  if (!base) return ''
  return `${TIBIA_HEADER}/monsters/${encodeURIComponent(base)}`
}
