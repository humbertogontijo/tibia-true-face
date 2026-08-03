export const WORLD_TABS = ['checker', 'bosses', 'mwc', 'raids'] as const

export type WorldTab = (typeof WORLD_TABS)[number]

export const DEFAULT_WORLD_TAB: WorldTab = 'checker'

export function parseWorldTab(raw: string | string[] | undefined): WorldTab {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value && (WORLD_TABS as readonly string[]).includes(value)) {
    return value as WorldTab
  }
  return DEFAULT_WORLD_TAB
}
