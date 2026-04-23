/**
 * Declarative compact card layouts. Edit `rows` arrays to move fields; each inner array is one grid row.
 * Repeating the same area id in adjacent cells merges into one spanning cell (CSS grid-template-areas).
 */

export type CharacterCardCompactLayoutId = 'default' | 'transpose'

export type CharacterCardCompactArea =
  | 'outfit'
  | 'name'
  | 'world'
  | 'level'
  | 'vocation'
  | 'achievementPoints'
  | 'huntingTaskPoints'
  | 'charmPointsTotal'
  | 'animusMasteries'
  | 'gems'
  | 'bossPoints'
  /** Empty cell in `grid-template-areas` (renders as `.`). */
  | '.'

export type CharacterCardCompactLayoutDefinition = {
  /** One array per grid row; each string is a {@link CharacterCardCompactArea} cell id. */
  rows: CharacterCardCompactArea[][]
  /** CSS `grid-template-columns` */
  templateColumns: string
  /** Optional `grid-template-rows` */
  templateRows?: string
}

export const CHARACTER_CARD_COMPACT_LAYOUTS: Record<
  CharacterCardCompactLayoutId,
  CharacterCardCompactLayoutDefinition
> = {
  /** Outfit full-width row on top; then name | level, world | vocation; then point stats (2 cols). */
  default: {
    rows: [
      ['outfit', 'outfit'],
      ['name', 'level'],
      ['world', 'vocation'],
      ['achievementPoints', 'huntingTaskPoints'],
      ['charmPointsTotal', 'gems'],
      ['bossPoints', 'animusMasteries'],
    ],
    templateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
  },
  transpose: {
    rows: [
      ['outfit', 'name', 'level', 'achievementPoints', 'charmPointsTotal', 'bossPoints'],
      ['outfit', 'world', 'vocation', 'huntingTaskPoints', 'gems', 'animusMasteries'],
    ],
    templateColumns: 'auto repeat(5, minmax(0, 1fr))',
  },
}

export function characterCardCompactTemplateAreas(
  layout: CharacterCardCompactLayoutDefinition,
): string {
  return layout.rows.map((row) => `"${row.join(' ')}"`).join(' ')
}
