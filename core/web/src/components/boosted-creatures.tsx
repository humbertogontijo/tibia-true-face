'use client'

import Image from 'next/image'
import { useTranslations } from 'next-intl'
import {
  BOOSTED_PEDESTAL_URL,
  boostedMonsterUrl,
  type DailyBoostsDto,
} from '@/lib/boosts'
import { cn } from '@/lib/utils'

type Props = {
  boosts: DailyBoostsDto
  className?: string
}

/**
 * Official tibia.com RightArtwork layout (measured on latestnews):
 *
 * | element  | natural | left | top | w×h    |
 * |----------|---------|------|-----|--------|
 * | Pedestal | 161×85  |  -13 | -121| 161×85 |
 * | Monster  |  64×64  |   -9 | -132|  64×64 |
 * | Boss     |  64×64  |   48 | -132|  64×64 |
 *
 * Below coordinates are shifted so the visual top-left is (0,0).
 */
const PEDESTAL = { left: 0, top: 11, w: 161, h: 85 } as const
const MONSTER = { left: 4, top: 0, w: 64, h: 64 } as const
const BOSS = { left: 61, top: 0, w: 64, h: 64 } as const
const ART_W = 161
const ART_H = 96

export function BoostedCreatures({ boosts, className }: Props) {
  const t = useTranslations('nav')
  const creature = boosts.boostedCreature
  const boss = boosts.boostedBoss

  if (!creature?.name && !boss?.name) return null

  const creatureSrc =
    creature?.fileName ? boostedMonsterUrl(creature.fileName) : null
  const bossSrc = boss?.fileName ? boostedMonsterUrl(boss.fileName) : null

  const creatureTitle = creature?.name
    ? t('boostedCreatureTitle', { name: creature.name })
    : undefined
  const bossTitle = boss?.name
    ? t('boostedBossTitle', { name: boss.name })
    : undefined

  return (
    <div
      className={cn('relative shrink-0 select-none', className)}
      style={{ width: ART_W, height: ART_H }}
      role="img"
      aria-label={[creatureTitle, bossTitle].filter(Boolean).join('. ')}
    >
      <Image
        src={BOOSTED_PEDESTAL_URL}
        alt=""
        width={PEDESTAL.w}
        height={PEDESTAL.h}
        className="pixelated pointer-events-none absolute z-0 max-w-none"
        style={{
          left: PEDESTAL.left,
          top: PEDESTAL.top,
          width: PEDESTAL.w,
          height: PEDESTAL.h,
        }}
        unoptimized
        priority
      />
      {creatureSrc ? (
        <Image
          src={creatureSrc}
          alt=""
          title={creatureTitle}
          width={MONSTER.w}
          height={MONSTER.h}
          className="pixelated absolute z-[15] max-w-none cursor-default"
          style={{
            left: MONSTER.left,
            top: MONSTER.top,
            width: MONSTER.w,
            height: MONSTER.h,
          }}
          unoptimized
          priority
        />
      ) : null}
      {bossSrc ? (
        <Image
          src={bossSrc}
          alt=""
          title={bossTitle}
          width={BOSS.w}
          height={BOSS.h}
          className="pixelated absolute z-[15] max-w-none cursor-default"
          style={{
            left: BOSS.left,
            top: BOSS.top,
            width: BOSS.w,
            height: BOSS.h,
          }}
          unoptimized
          priority
        />
      ) : null}
      <span className="sr-only">
        {[creatureTitle, bossTitle].filter(Boolean).join('. ')}
      </span>
    </div>
  )
}
