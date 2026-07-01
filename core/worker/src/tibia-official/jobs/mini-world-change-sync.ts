import {
  fetchObserverMiniWorldChanges,
  groupMiniWorldChangesByWorld,
  observerBearerTokenFromEnv,
  parseObserverMiniWorldChangesJson,
} from '@tibia-true-face/tibia-observer'
import type { Db } from '@tibia-true-face/db'
import { miniWorldChangeState } from '@tibia-true-face/db/schema'

/**
 * Poll Tibia Observer for mini world changes and upsert per-world active title lists.
 * Requires `OBSERVER_BEARER_TOKEN` in the environment.
 */
export async function runMiniWorldChangeSyncJob(
  db: Db,
): Promise<{ worlds: number; observedAt: string }> {
  const token = observerBearerTokenFromEnv()
  if (!token) {
    throw new Error('[mwc-sync] OBSERVER_BEARER_TOKEN is not set')
  }

  const raw = await fetchObserverMiniWorldChanges({ bearerToken: token })
  const entries = parseObserverMiniWorldChangesJson(raw)
  const byWorld = groupMiniWorldChangesByWorld(entries)
  const observedAt = new Date()

  let worlds = 0
  for (const [worldName, activeTitles] of byWorld) {
    if (worldName === '*') {
      // Global entries without world — skip until we know target worlds
      continue
    }
    await db
      .insert(miniWorldChangeState)
      .values({ worldName, activeTitles, observedAt })
      .onConflictDoUpdate({
        target: [miniWorldChangeState.worldName],
        set: { activeTitles, observedAt },
      })
    worlds += 1
  }

  return { worlds, observedAt: observedAt.toISOString() }
}
