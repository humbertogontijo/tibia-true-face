import { eq } from 'drizzle-orm'
import type { BestiaryEntry, BestiaryProgress, BosstiaryProgress } from '@tibiagram/shared'
import {
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
} from '@tibiagram/shared'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import {
  characterAchievements,
  characterBestiary,
  characterBosstiary,
} from './schema'
import * as schema from './schema'

type Db = PostgresJsDatabase<typeof schema>

/** Owner/paste compendium only (no bazaar rows). */
export type CharacterInputCompendium = {
  inputAchievements: string[] | null
  inputBestiary: BestiaryProgress | null
  inputBosstiary: BosstiaryProgress | null
}

/**
 * Replaces `character_*` junction rows from user input fields (paste / editor).
 * Bazaar data lives on `auction_*` tables.
 */
export async function loadCharacterInputCompendium(
  db: Db,
  characterId: string,
): Promise<CharacterInputCompendium> {
  const ach = await db
    .select({ slug: characterAchievements.slug })
    .from(characterAchievements)
    .where(eq(characterAchievements.characterId, characterId))

  const bestRows = await db
    .select()
    .from(characterBestiary)
    .where(eq(characterBestiary.characterId, characterId))

  const bossRows = await db
    .select()
    .from(characterBosstiary)
    .where(eq(characterBosstiary.characterId, characterId))

  const inputBestiary: BestiaryProgress = {
    entries: bestRows.map(
      (r): BestiaryEntry => ({
        slug: r.slug,
        step: r.step as BestiaryEntry['step'],
        kills: r.kills,
        name: r.displayName ?? '',
        masteryUnlocked: r.masteryUnlocked,
      }),
    ),
  }

  const inputBosstiary: BosstiaryProgress = {
    entries: bossRows.map((r) => ({
      slug: r.slug,
      step: r.step as BosstiaryProgress['entries'][0]['step'],
      kills: r.kills,
      name: r.displayName ?? '',
    })),
  }

  return {
    inputAchievements: ach.map((r) => r.slug),
    inputBestiary,
    inputBosstiary,
  }
}

export async function replaceCharacterInputCompendium(
  db: Db,
  characterId: string,
  input: CharacterInputCompendium,
) {
  const ach = [...new Set(input.inputAchievements ?? [])].filter(Boolean)
  const best = input.inputBestiary
  const boss = input.inputBosstiary

  await db.transaction(async (tx) => {
    await tx
      .delete(characterAchievements)
      .where(eq(characterAchievements.characterId, characterId))
    await tx.delete(characterBestiary).where(eq(characterBestiary.characterId, characterId))
    await tx.delete(characterBosstiary).where(eq(characterBosstiary.characterId, characterId))

    if (ach.length) {
      await tx.insert(characterAchievements).values(ach.map((slug) => ({ characterId, slug })))
    }

    if (best?.entries?.length) {
      await tx.insert(characterBestiary).values(
        best.entries.map((e) => ({
          characterId,
          slug: normalizeBestiaryEntrySlug(e),
          step: e.step,
          kills: e.kills,
          masteryUnlocked: e.masteryUnlocked,
          displayName: e.name,
        })),
      )
    }

    if (boss?.entries?.length) {
      await tx.insert(characterBosstiary).values(
        boss.entries.map((e) => ({
          characterId,
          slug: normalizeBosstiaryEntrySlug(e),
          step: e.step,
          kills: e.kills,
          displayName: e.name,
        })),
      )
    }
  })
}

export type { CharacterInputCompendium as CompendiumSnapshot }
