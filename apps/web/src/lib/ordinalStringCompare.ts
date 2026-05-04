/**
 * Lexicographic compare using UTF-16 code units (JavaScript’s native string order).
 * Titles that share a prefix sort with uppercase letters before lowercase at the first
 * differing position (e.g. `"A Study…"` before `"A reliable…"`), unlike
 * `localeCompare`, which follows linguistic collation (e.g. `r` before `s`).
 */
export function compareOrdinal(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}
