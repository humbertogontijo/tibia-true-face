/** Strip SQL LIKE wildcards from user input so filters stay substring matches. */
export function sqlLikeFragment(s: string): string {
  return s.replace(/[%_\\]/g, '')
}
