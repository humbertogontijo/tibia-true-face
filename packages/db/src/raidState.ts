import { asc, eq } from 'drizzle-orm'
import type { Db } from './index'
import {
  raidState,
  type RaidAnnouncementRow,
} from './schema'

export type RaidWorldState = {
  worldName: string
  announcements: RaidAnnouncementRow[]
  observedAt: Date
}

export async function getAllRaidStates(db: Db): Promise<RaidWorldState[]> {
  const rows = await db
    .select({
      worldName: raidState.worldName,
      announcements: raidState.announcements,
      observedAt: raidState.observedAt,
    })
    .from(raidState)
    .orderBy(asc(raidState.worldName))
  return rows.map((r) => ({
    worldName: r.worldName,
    announcements: r.announcements ?? [],
    observedAt: r.observedAt,
  }))
}

export async function getRaidStateForWorld(
  db: Db,
  worldName: string,
): Promise<RaidWorldState | null> {
  const [row] = await db
    .select({
      worldName: raidState.worldName,
      announcements: raidState.announcements,
      observedAt: raidState.observedAt,
    })
    .from(raidState)
    .where(eq(raidState.worldName, worldName))
    .limit(1)
  if (!row) return null
  return {
    worldName: row.worldName,
    announcements: row.announcements ?? [],
    observedAt: row.observedAt,
  }
}

export async function upsertRaidState(
  db: Db,
  worldName: string,
  announcements: RaidAnnouncementRow[],
  observedAt: Date = new Date(),
): Promise<void> {
  const world = worldName.trim()
  if (!world) return
  await db
    .insert(raidState)
    .values({
      worldName: world,
      announcements,
      observedAt,
    })
    .onConflictDoUpdate({
      target: [raidState.worldName],
      set: {
        announcements,
        observedAt,
      },
    })
}
