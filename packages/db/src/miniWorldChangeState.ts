import { eq } from 'drizzle-orm'
import type { Db } from './index'
import { miniWorldChangeState } from './schema'

/** Sentinel row for global (all-world) MWC titles from Tibia Observer. */
export const MWC_GLOBAL_WORLD_SENTINEL = '*'

export async function getGlobalMwcTitles(db: Db): Promise<Set<string> | null> {
  const [row] = await db
    .select({ activeTitles: miniWorldChangeState.activeTitles })
    .from(miniWorldChangeState)
    .where(eq(miniWorldChangeState.worldName, MWC_GLOBAL_WORLD_SENTINEL))
    .limit(1)
  if (!row) return null
  return new Set(row.activeTitles.map((t) => t.toLowerCase()))
}

export async function getActiveMwcTitlesForWorld(
  db: Db,
  worldName: string,
): Promise<Set<string> | null> {
  const world = worldName.trim()
  if (!world) return null

  const [worldRow, globalTitles] = await Promise.all([
    db
      .select({ activeTitles: miniWorldChangeState.activeTitles })
      .from(miniWorldChangeState)
      .where(eq(miniWorldChangeState.worldName, world))
      .limit(1),
    getGlobalMwcTitles(db),
  ])

  if (!worldRow[0] && globalTitles == null) return null

  const merged = new Set<string>()
  for (const t of worldRow[0]?.activeTitles ?? []) {
    merged.add(t.toLowerCase())
  }
  for (const t of globalTitles ?? []) {
    merged.add(t)
  }
  return merged
}

export async function getAllMiniWorldChangeStates(
  db: Db,
): Promise<Map<string, string[]>> {
  const rows = await db
    .select({
      worldName: miniWorldChangeState.worldName,
      activeTitles: miniWorldChangeState.activeTitles,
    })
    .from(miniWorldChangeState)
  const out = new Map<string, string[]>()
  for (const row of rows) {
    out.set(row.worldName, row.activeTitles)
  }
  return out
}
