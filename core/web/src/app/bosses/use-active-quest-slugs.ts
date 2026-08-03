'use client'

import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import { questSeasonality } from '@tibia-true-face/shared'
import { useEffect, useMemo, useState } from 'react'

/** Active seasonal quest slugs (minute-resolution), for boss-check schedules. */
export function useActiveQuestSlugs(): ReadonlySet<string> {
  const catalog = useTibiaWikiCatalog()
  const [seasonalityMinute, setSeasonalityMinute] = useState(() =>
    Math.floor(Date.now() / 60_000),
  )

  useEffect(() => {
    const tick = () => {
      const minute = Math.floor(Date.now() / 60_000)
      setSeasonalityMinute((prev) => (prev === minute ? prev : minute))
    }
    const id = window.setInterval(tick, 30_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const key = useMemo(() => {
    const slugs: string[] = []
    if (!catalog?.quests) return ''
    const nowDate = new Date(seasonalityMinute * 60_000)
    for (const q of catalog.quests) {
      if (questSeasonality(q, nowDate).activeNow) {
        slugs.push(q.slug)
      }
    }
    return slugs.sort().join(',')
  }, [catalog?.quests, seasonalityMinute])

  return useMemo(
    () => new Set(key ? key.split(',') : []),
    [key],
  )
}
