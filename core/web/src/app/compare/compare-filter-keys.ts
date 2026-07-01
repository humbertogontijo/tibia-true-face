/**
 * Stable tokens for compare column filters (URL + checkbox values).
 */

export function populationPctToken(p: number): string {
  return String(Math.round(p * 1e9) / 1e9)
}

export function bestiarySideToken(
  side: { step: number; kills: number; masteryUnlocked: boolean } | null,
): string {
  if (!side) return '__none__'
  return `${side.step}:${side.kills}:${side.masteryUnlocked ? 1 : 0}`
}

export function bosstiarySideToken(side: { step: number; kills: number } | null): string {
  if (!side) return '__none__'
  return `${side.step}:${side.kills}`
}

export const ynYes = 'y'
export const ynNo = 'n'

export function boolToYn(v: boolean): string {
  return v ? ynYes : ynNo
}

export const achievementAvailabilityUnlocked = 'unlocked'
export const achievementAvailabilityAvailable = 'available'
export const achievementAvailabilityBlocked = 'blocked'
export const achievementAvailabilitySeasonal = 'seasonal'
export const achievementAvailabilityMwcInactive = 'mwc_inactive'
