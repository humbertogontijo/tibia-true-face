const TIBIA_FANDOM_WIKI = 'https://tibia.fandom.com/wiki'

/**
 * Builds the canonical Tibia Wiki (Fandom) article URL for a page title.
 * Handles `[[Page]]` titles with spaces (→ underscores) and subpages (`Foo/Bar`).
 */
export function tibiaFandomWikiArticleUrl(articleTitle: string): string {
  const t = articleTitle.trim()
  if (!t) return `${TIBIA_FANDOM_WIKI}/Tibia`
  const path = t
    .split('/')
    .map((segment) => segment.trim().replace(/\s+/g, '_'))
    .map((segment) => encodeURIComponent(segment))
    .join('/')
  return `${TIBIA_FANDOM_WIKI}/${path}`
}

export type WikiSpoilerSegment =
  | { type: 'text'; text: string }
  | { type: 'link'; page: string; label: string }

/**
 * Splits TibiaWiki spoiler text into plain runs and `[[Page]]` / `[[Page|Label]]` links.
 */
export function parseWikiSpoilerSegments(s: string | null | undefined): WikiSpoilerSegment[] {
  if (s == null) return []
  const t = s
  if (!t.trim()) return []

  const segments: WikiSpoilerSegment[] = []
  const re = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(t)) !== null) {
    if (m.index > last) {
      segments.push({ type: 'text', text: t.slice(last, m.index) })
    }
    const page = m[1].trim()
    const label = (m[2] ?? m[1]).trim()
    if (page) {
      segments.push({ type: 'link', page, label: label || page })
    }
    last = m.index + m[0].length
  }
  if (last < t.length) {
    segments.push({ type: 'text', text: t.slice(last) })
  }
  return segments
}
