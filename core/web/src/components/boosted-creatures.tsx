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
 * Official-style dual pedestal: creature + boss on one pedestal GIF
 * (same composition as tibia.com header RightArtwork).
 */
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
      className={cn(
        'group relative flex h-[3.25rem] w-[4.25rem] shrink-0 select-none items-end justify-center sm:h-[3.5rem] sm:w-[4.75rem]',
        className,
      )}
      role="img"
      aria-label={[creatureTitle, bossTitle].filter(Boolean).join('. ')}
    >
      <Image
        src={BOOSTED_PEDESTAL_URL}
        alt=""
        width={64}
        height={64}
        className="pixelated pointer-events-none absolute bottom-0 left-1/2 z-0 h-[2.15rem] w-[4.25rem] -translate-x-1/2 object-contain object-bottom sm:h-[2.35rem] sm:w-[4.75rem]"
        unoptimized
        priority
      />
      {creatureSrc ? (
        <Image
          src={creatureSrc}
          alt=""
          title={creatureTitle}
          width={64}
          height={64}
          className="pixelated pointer-events-none absolute bottom-[0.85rem] left-[-0.1rem] z-10 h-9 w-9 object-contain object-bottom drop-shadow-sm sm:bottom-[0.9rem] sm:left-0 sm:h-10 sm:w-10"
          unoptimized
          priority
        />
      ) : creature?.name ? (
        <span
          className="absolute bottom-[1.1rem] left-0 z-10 max-w-[2rem] truncate text-[9px] font-bold leading-tight text-primary"
          title={creatureTitle}
        >
          {creature.name}
        </span>
      ) : null}
      {bossSrc ? (
        <Image
          src={bossSrc}
          alt=""
          title={bossTitle}
          width={64}
          height={64}
          className="pixelated pointer-events-none absolute bottom-[0.85rem] right-[-0.1rem] z-10 h-9 w-9 object-contain object-bottom drop-shadow-sm sm:bottom-[0.9rem] sm:right-0 sm:h-10 sm:w-10"
          unoptimized
          priority
        />
      ) : boss?.name ? (
        <span
          className="absolute bottom-[1.1rem] right-0 z-10 max-w-[2rem] truncate text-right text-[9px] font-bold leading-tight text-primary"
          title={bossTitle}
        >
          {boss.name}
        </span>
      ) : null}
      <span className="sr-only">
        {[creatureTitle, bossTitle].filter(Boolean).join('. ')}
      </span>
    </div>
  )
}
