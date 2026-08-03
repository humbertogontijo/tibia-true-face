'use client'

import { useBossCheckSession } from '@/app/bosses/boss-check-session'
import { Button } from '@/components/ui/button'
import { browserTimeZone } from '@/lib/browser-time-zone'
import { cn } from '@/lib/utils'
import { listNextBossChecks } from '@tibia-true-face/shared'
import { Square, Volume2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useMemo, useState } from 'react'
import { Link } from '@/i18n/navigation'

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * Global creature-checker activity chip in the site header.
 * Visible while alarm audio is armed so players can leave Worlds without
 * losing track of the next check.
 */
export function CreatureCheckActivity({ className }: { className?: string }) {
  const t = useTranslations('nav')
  const {
    audioPlaying,
    setAudioPlaying,
    soundByBoss,
    bootTime,
    activeQuestSlugs,
    hydrated,
  } = useBossCheckSession()
  const [now, setNow] = useState(() => Date.now())

  const tracking = hydrated && audioPlaying && soundByBoss.size > 0

  useEffect(() => {
    if (!tracking) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [tracking])

  const next = useMemo(() => {
    if (!tracking) return null
    const checks = listNextBossChecks(bootTime, {
      now: new Date(now),
      activeQuestSlugs,
      timeZone: browserTimeZone(),
    })
    let best: { name: string; msUntil: number } | null = null
    for (const check of checks) {
      if (!soundByBoss.has(check.def.id)) continue
      if (!best || check.msUntil < best.msUntil) {
        best = { name: check.def.name, msUntil: check.msUntil }
      }
    }
    return best
  }, [activeQuestSlugs, bootTime, now, soundByBoss, tracking])

  if (!tracking) return null

  return (
    <div
      className={cn(
        'inline-flex max-w-[11rem] items-center gap-1.5 rounded-sm border-2 border-primary/40 bg-primary/10 px-1.5 py-1 sm:max-w-none sm:gap-2 sm:px-2',
        className,
      )}
    >
      <span
        className="relative flex size-2 shrink-0"
        aria-hidden
      >
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/55 opacity-75" />
        <span className="relative inline-flex size-2 rounded-full bg-primary" />
      </span>
      <Volume2 className="hidden size-3.5 shrink-0 text-primary sm:block" aria-hidden />
      <Link
        href="/worlds?tab=checker"
        className="min-w-0 flex-1 text-left no-underline outline-none focus-visible:ring-2 focus-visible:ring-ring"
        title={t('checkActivityOpen')}
      >
        <span className="block truncate text-[10px] font-bold uppercase tracking-wide text-primary">
          {t('checkActivityLabel')}
        </span>
        <span
          className="block truncate font-mono text-[11px] tabular-nums leading-tight text-foreground"
          suppressHydrationWarning
        >
          {next
            ? t('checkActivityNext', {
                boss: next.name,
                time: formatCountdown(next.msUntil),
              })
            : t('checkActivityArmed')}
        </span>
      </Link>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7 shrink-0 rounded-sm shadow-none"
        title={t('checkActivityStop')}
        aria-label={t('checkActivityStop')}
        onClick={() => setAudioPlaying(false)}
      >
        <Square className="size-3.5 fill-current" aria-hidden />
      </Button>
    </div>
  )
}
