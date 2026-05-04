/** Formats population share (0–100, fractional) for compare UI. */
export function formatPopulationPercent(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) return '0%'
  if (pct < 0.01) return `${pct.toFixed(4)}%`
  if (pct < 1) return `${pct.toFixed(3)}%`
  return `${pct.toFixed(2)}%`
}
