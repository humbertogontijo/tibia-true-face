export {
  extractWikiLinkPages,
  normalizeWikiTooltipText,
  parseWikiSpoilerSegments,
  type WikiSpoilerSegment,
} from '@tibia-true-face/shared/wikiMarkup'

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
