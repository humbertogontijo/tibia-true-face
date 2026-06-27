const DEFAULT_TIBIA_WIKI_API_BASE = 'https://tibiawiki.dev/api'
const DEFAULT_FETCH_TIMEOUT_MS = 300_000

export type TibiaWikiExpandResource =
  | 'achievements'
  | 'outfits'
  | 'mounts'
  | 'quests'
  | 'items'
  | 'creatures'

export type TibiaWikiRawSources = {
  achievements: unknown
  outfits: unknown
  mounts: unknown
  quests: unknown
  items: unknown
  creatures: unknown
}

export function tibiaWikiApiBase(): string {
  const raw = process.env.TIBIA_WIKI_API_BASE?.trim()
  return (raw && raw.replace(/\/$/, '')) || DEFAULT_TIBIA_WIKI_API_BASE
}

async function fetchExpandJson(resource: TibiaWikiExpandResource): Promise<unknown> {
  const base = tibiaWikiApiBase()
  const url = `${base}/${resource}?expand=true`
  console.log(`[tibia-wiki] fetch ${url}`)
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(DEFAULT_FETCH_TIMEOUT_MS),
  })
  if (!res.ok) {
    throw new Error(`[tibia-wiki] fetch failed ${url} -> ${res.status}`)
  }
  const data: unknown = await res.json()
  if (!Array.isArray(data)) {
    throw new Error(`[tibia-wiki] expected JSON array from ${url}`)
  }
  console.log(`[tibia-wiki] fetched ${resource}: ${String(data.length)} rows`)
  return data
}

/** Pull expanded JSON arrays from TibiaWiki API (`?expand=true`). */
export async function fetchTibiaWikiRawSources(): Promise<TibiaWikiRawSources> {
  const resources: TibiaWikiExpandResource[] = [
    'achievements',
    'outfits',
    'mounts',
    'quests',
    'items',
    'creatures',
  ]
  const entries = await Promise.all(
    resources.map(async (resource) => [resource, await fetchExpandJson(resource)] as const),
  )
  return Object.fromEntries(entries) as TibiaWikiRawSources
}
