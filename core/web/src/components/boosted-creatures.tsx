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
        'group relative flex h-[4.75rem] w-[6.5rem] shrink-0 select-none items-end justify-center sm:h-[5.5rem] sm:w-[7.5rem]',
        className,
      )}
      role="img"
      aria-label={[creatureTitle, bossTitle].filter(Boolean).join('. ')}
    >
      <Image
        src={BOOSTED_PEDESTAL_URL}
        alt=""
        width={128}
        height={128}
        className="pixelated pointer-events-none absolute bottom-0 left-1/2 z-0 h-[3.15rem] w-[6.5rem] -translate-x-1/2 object-contain object-bottom sm:h-[3.65rem] sm:w-[7.5rem]"
        unoptimized
        priority
      />
      {creatureSrc ? (
        <Image
          src={creatureSrc}
          alt=""
          title={creatureTitle}
          width={96}
          height={96}
          className="pixelated pointer-events-none absolute bottom-[1.25rem] left-[-0.15rem] z-10 h-[3.25rem] w-[3.25rem] object-contain object-bottom drop-shadow-sm sm:bottom-[1.4rem] sm:left-0 sm:h-[3.75rem] sm:w-[3.75rem]"
          unoptimized
          priority
        />
      ) : creature?.name ? (
        <span
          className="absolute bottom-[1.6rem] left-0 z-10 max-w-[2.75rem] truncate text-[10px] font-bold leading-tight text-primary sm:max-w-[3.25rem] sm:text-xs"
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
          width={96}
          height={96}
          className="pixelated pointer-events-none absolute bottom-[1.25rem] right-[-0.15rem] z-10 h-[3.25rem] w-[3.25rem] object-contain object-bottom drop-shadow-sm sm:bottom-[1.4rem] sm:right-0 sm:h-[3.75rem] sm:w-[3.75rem]"
          unoptimized
          priority
        />
      ) : boss?.name ? (
        <span
          className="absolute bottom-[1.6rem] right-0 z-10 max-w-[2.75rem] truncate text-right text-[10px] font-bold leading-tight text-primary sm:max-w-[3.25rem] sm:text-xs"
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
