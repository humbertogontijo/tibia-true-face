/** Bitmask: sources that have contributed data to `characters.provenance`. */
export const CHARACTER_PROVENANCE = {
  auction: 1,
  tibiaData: 2,
  paste: 4,
} as const

export function mergeCharacterProvenance(
  current: number | null | undefined,
  flags: number,
): number {
  return (current ?? 0) | flags
}
