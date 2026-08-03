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

/** Header monster sprite from Observer `fileName` (e.g. `rat` or `rat.gif`). */
export function boostedMonsterUrl(fileName: string): string {
  let base = fileName.trim().replace(/^\/+/, '')
  if (!base) return ''
  // Observer often returns basename without extension; official assets are .gif.
  if (!/\.[a-z0-9]+$/i.test(base)) {
    base = `${base}.gif`
  }
  return `${TIBIA_HEADER}/monsters/${encodeURIComponent(base)}`
}
