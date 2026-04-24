import type { BossToken } from '../trackedBosses'

/**
 * Extra Tibia.com kill-statistic row names merged into a tracked boss (exevo `multinameBosses`).
 */
export const multinameKillStatRowNames: ReadonlyMap<
  BossToken,
  readonly string[]
> = new Map([
  [
    'Rotrender',
    [
      'Rotrender',
      'Rotrender Hexed Scourge',
      'Rotrender Hexed Horror',
      'Rotrender Scourge Of Azzilon',
    ],
  ],
  ['Morshabaal', ['Morshabaal', 'Enraged Morshabaal', 'Furious Morshabaal']],
])
