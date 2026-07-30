import { asc, eq } from 'drizzle-orm'
import type { Db } from './index'
import {
  miniWorldChangeState,
  type MiniWorldChangeNotificationRow,
} from './schema'

/** Sentinel row for global (all-world) MWC titles from Tibia Observer. */
export const MWC_GLOBAL_WORLD_SENTINEL = '*'

export type MiniWorldChangeWorldState = {
  worldName: string
  activeTitles: string[]
  notifications: MiniWorldChangeNotificationRow[]
  maxNotificationId: number
  bootDetectedAt: Date | null
  observedAt: Date
}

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
): Promise<MiniWorldChangeWorldState[]> {
  const rows = await db
    .select({
      worldName: miniWorldChangeState.worldName,
      activeTitles: miniWorldChangeState.activeTitles,
      notifications: miniWorldChangeState.notifications,
      maxNotificationId: miniWorldChangeState.maxNotificationId,
      bootDetectedAt: miniWorldChangeState.bootDetectedAt,
      observedAt: miniWorldChangeState.observedAt,
    })
    .from(miniWorldChangeState)
    .orderBy(asc(miniWorldChangeState.worldName))
  return rows.map((r) => ({
    worldName: r.worldName,
    activeTitles: r.activeTitles,
    notifications: r.notifications ?? [],
    maxNotificationId: r.maxNotificationId ?? 0,
    bootDetectedAt: r.bootDetectedAt,
    observedAt: r.observedAt,
  }))
}

export async function getMiniWorldChangeStateForWorld(
  db: Db,
  worldName: string,
): Promise<MiniWorldChangeWorldState | null> {
  const [row] = await db
    .select({
      worldName: miniWorldChangeState.worldName,
      activeTitles: miniWorldChangeState.activeTitles,
      notifications: miniWorldChangeState.notifications,
      maxNotificationId: miniWorldChangeState.maxNotificationId,
      bootDetectedAt: miniWorldChangeState.bootDetectedAt,
      observedAt: miniWorldChangeState.observedAt,
    })
    .from(miniWorldChangeState)
    .where(eq(miniWorldChangeState.worldName, worldName))
    .limit(1)
  if (!row) return null
  return {
    worldName: row.worldName,
    activeTitles: row.activeTitles,
    notifications: row.notifications ?? [],
    maxNotificationId: row.maxNotificationId ?? 0,
    bootDetectedAt: row.bootDetectedAt,
    observedAt: row.observedAt,
  }
}
