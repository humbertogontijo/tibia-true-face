export function formatCharacterStatNum(n: number | null | undefined) {
  if (n == null) return '—'
  return n.toLocaleString()
}

/** Formatted `XL YR ZG` when any gem count is present; otherwise `null` (card shows —). */
export function formatCharacterGemsLrgLabel(
  gemLesser: number | null | undefined,
  gemRegular: number | null | undefined,
  gemGreater: number | null | undefined,
): string | null {
  if (gemLesser == null && gemRegular == null && gemGreater == null) return null
  const gl = gemLesser ?? 0
  const gr = gemRegular ?? 0
  const gg = gemGreater ?? 0
  return `${gl}L ${gr}R ${gg}G`
}
