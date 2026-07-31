/** Browser (or runtime) IANA timezone — never force a game/server zone for UI dates. */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}
