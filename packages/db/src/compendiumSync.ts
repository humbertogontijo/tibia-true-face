import { and, eq } from 'drizzle-orm'
import type { BestiaryEntry, BestiaryProgress, BosstiaryProgress } from '@tibia-true-face/shared'
import {
  dedupeCompendiumAchievementIds,
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
} from '@tibia-true-face/shared'
import { filterValidAchievementIds } from '@tibia-true-face/shared/catalog/achievementCatalogLookup'
import { getPublicWikiCatalog } from '@tibia-true-face/tibia-wiki'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import {
  compendiumAchievements,
  compendiumBestiary,
  compendiumBosstiary,
  compendiumOwner,
} from './schema'
import * as schema from './schema'

type Db = PostgresJsDatabase<typeof schema>

/** Owner/paste compendium only (no `auction` listing rows). */
export type CharacterInputCompendium = {
  /** Tibia client achievement ids. */
  inputAchievements: string[] | null
  inputBestiary: BestiaryProgress | null
  inputBosstiary: BosstiaryProgress | null
}

function achievementIdsFromInput(tokens: readonly string[]): string[] {
  const wiki = getPublicWikiCatalog()
  return dedupeCompendiumAchievementIds(filterValidAchievementIds(wiki, tokens))
}

/**
 * Replaces `compendium_*` rows for `owner_kind = character` from user input fields (paste / editor).
 * Bazaar data lives on the same tables with `owner_kind = auction`.
 */
export async function loadCharacterInputCompendium(
  db: Db,
  characterId: string,
): Promise<CharacterInputCompendium> {
  const ach = await db
    .select({ achievementId: compendiumAchievements.achievementId })
    .from(compendiumAchievements)
    .where(
      and(
        eq(compendiumAchievements.ownerKind, compendiumOwner.character),
        eq(compendiumAchievements.ownerId, characterId),
      ),
    )

  const bestRows = await db
    .select()
    .from(compendiumBestiary)
    .where(
      and(
        eq(compendiumBestiary.ownerKind, compendiumOwner.character),
        eq(compendiumBestiary.ownerId, characterId),
      ),
    )

  const bossRows = await db
    .select()
    .from(compendiumBosstiary)
    .where(
      and(
        eq(compendiumBosstiary.ownerKind, compendiumOwner.character),
        eq(compendiumBosstiary.ownerId, characterId),
      ),
    )

  const inputBestiary: BestiaryProgress = {
    entries: bestRows.map(
      (r): BestiaryEntry => ({
        slug: r.slug,
        step: r.step as BestiaryEntry['step'],
        kills: r.kills,
        masteryUnlocked: r.masteryUnlocked,
      }),
    ),
  }

  const inputBosstiary: BosstiaryProgress = {
    entries: bossRows.map((r) => ({
      slug: r.slug,
      step: r.step as BosstiaryProgress['entries'][0]['step'],
      kills: r.kills,
    })),
  }

  return {
    inputAchievements: ach.map((r) => r.achievementId),
    inputBestiary,
    inputBosstiary,
  }
}

export async function replaceCharacterInputCompendium(
  db: Db,
  characterId: string,
  input: CharacterInputCompendium,
) {
  const ach = achievementIdsFromInput(input.inputAchievements ?? [])
  const best = input.inputBestiary
  const boss = input.inputBosstiary

  const owner = compendiumOwner.character

  await db.transaction(async (tx) => {
    await tx
      .delete(compendiumAchievements)
      .where(
        and(
          eq(compendiumAchievements.ownerKind, owner),
          eq(compendiumAchievements.ownerId, characterId),
        ),
      )
    await tx
      .delete(compendiumBestiary)
      .where(
        and(
          eq(compendiumBestiary.ownerKind, owner),
          eq(compendiumBestiary.ownerId, characterId),
        ),
      )
    await tx
      .delete(compendiumBosstiary)
      .where(
        and(
          eq(compendiumBosstiary.ownerKind, owner),
          eq(compendiumBosstiary.ownerId, characterId),
        ),
      )

    if (ach.length) {
      await tx.insert(compendiumAchievements).values(
        ach.map((achievementId) => ({ ownerKind: owner, ownerId: characterId, achievementId })),
      )
    }

    if (best?.entries?.length) {
      await tx.insert(compendiumBestiary).values(
        best.entries.map((e) => ({
          ownerKind: owner,
          ownerId: characterId,
          slug: normalizeBestiaryEntrySlug(e),
          step: e.step,
          kills: e.kills,
          masteryUnlocked: e.masteryUnlocked,
        })),
      )
    }

    if (boss?.entries?.length) {
      await tx.insert(compendiumBosstiary).values(
        boss.entries.map((e) => ({
          ownerKind: owner,
          ownerId: characterId,
          slug: normalizeBosstiaryEntrySlug(e),
          step: e.step,
          kills: e.kills,
        })),
      )
    }
  })
}

export type { CharacterInputCompendium as CompendiumSnapshot }
