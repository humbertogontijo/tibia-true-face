import type { CharacterCardModel } from '@/components/character-card-types'
import type { PublicCharacter } from '@/lib/characterProfileTypes'

export function publicCharacterToCardModel(c: PublicCharacter): CharacterCardModel {
  return {
    id: c.id,
    name: c.name,
    world: c.world,
    level: c.level,
    vocation: c.vocation,
    sex: c.sex,
    achievementPoints: c.achievementPoints,
    bossPoints: c.bossPoints,
    huntingTaskPoints: c.huntingTaskPoints,
    charmPointsTotal: c.charmPointsTotal,
    gemLesser: c.gemLesser,
    gemRegular: c.gemRegular,
    gemGreater: c.gemGreater,
    animusMasteries: c.animusMasteries,
    transfer: c.transfer,
    battleyeDate: c.battleyeDate,
    transferType: c.transferType,
    outfit: c.outfit,
    pointStatSnapshot: c.pointStatSnapshot,
    completeness: c.completeness,
  }
}
