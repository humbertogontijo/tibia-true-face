import { eq } from 'drizzle-orm'
import type { Db } from './index'
import { miniWorldChangeState } from './schema'

export async function getActiveMwcTitlesForWorld(
  db: Db,
  worldName: string,
): Promise<Set<string> | null> {
  const world = worldName.trim()
  if (!world) return null
  const [row] = await db
    .select({ activeTitles: miniWorldChangeState.activeTitles })
    .from(miniWorldChangeState)
    .where(eq(miniWorldChangeState.worldName, world))
    .limit(1)
  if (!row) return null
  return new Set(row.activeTitles.map((t) => t.toLowerCase()))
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
