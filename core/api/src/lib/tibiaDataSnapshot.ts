import { eq } from 'drizzle-orm'
import type { Db } from '@tibia-true-face/db'
import { characterData, characters } from '@tibia-true-face/db/schema'
import { CHARACTER_PROVENANCE, mergeCharacterProvenance, normalizeCharacterName } from '@tibia-true-face/shared'
import {
  fetchTibiaDataCharacter,
  type TibiaDataCharacterSnapshotFields,
} from '@tibia-true-face/tibia-data'

export function snapshotToCharacterTibiaDataRow(
  characterId: string,
  snapshot: TibiaDataCharacterSnapshotFields,
  now: Date,
) {
  return {
    characterId,
    informationTimestamp: snapshot.informationTimestamp,
    name: snapshot.name,
    title: snapshot.title,
    unlockedTitles: snapshot.unlockedTitles,
    sex: snapshot.sex,
    vocation: snapshot.vocation,
    level: snapshot.level,
    world: snapshot.world,
    residence: snapshot.residence,
    achievementPoints: snapshot.achievementPoints,
    lastLogin: snapshot.lastLogin,
    accountStatus: snapshot.accountStatus,
    comment: snapshot.comment,
    guildName: snapshot.guildName,
    guildRank: snapshot.guildRank,
    accountCreated: snapshot.accountCreated,
    loyaltyTitle: snapshot.loyaltyTitle,
    achievements: snapshot.achievements,
    otherCharacters: snapshot.otherCharacters,
    createdAt: now,
    updatedAt: now,
  }
}

/**
 * Public compare flow: fetch Tibia Data `/character/:name` and attach a fresh snapshot.
 * Creates a `characters` row when missing (no account link). No-op when Tibia Data has no match.
 */
export async function refreshTibiaDataByCharacterName(
  db: Db,
  rawName: string,
): Promise<boolean> {
  const name = normalizeCharacterName(rawName)
  const full = await fetchTibiaDataCharacter(name)
  if (!full) return false

  const now = new Date()
  const [existing] = await db
    .select({ id: characters.id, provenance: characters.provenance })
    .from(characters)
    .where(eq(characters.name, name))
    .limit(1)

  let characterId: string
  if (existing) {
    characterId = existing.id
  } else {
    const [inserted] = await db
      .insert(characters)
      .values({
        name,
        provenance: CHARACTER_PROVENANCE.tibiaData,
        sourceUpdatedAt: now,
      })
      .returning({ id: characters.id })
    if (!inserted) return false
    characterId = inserted.id
  }

  const [ctd] = await db
    .insert(characterData)
    .values(snapshotToCharacterTibiaDataRow(characterId, full.snapshot, now))
    .returning({ id: characterData.id })
  if (!ctd) return false

  const prov = mergeCharacterProvenance(
    existing?.provenance,
    CHARACTER_PROVENANCE.tibiaData,
  )

  await db
    .update(characters)
    .set({
      characterDataId: ctd.id,
      provenance: prov,
      sourceUpdatedAt: now,
      updatedAt: now,
    })
    .where(eq(characters.id, characterId))

  return true
}
