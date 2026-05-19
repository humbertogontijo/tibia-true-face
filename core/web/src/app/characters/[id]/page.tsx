'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { usePathname, useRouter } from '@/i18n/navigation'
import { authClient } from '@/lib/auth-client'
import { api } from '@/lib/api'
import type { CharacterCardModel } from '@/components/character-card-types'
import { CharacterCardPublicMenu } from '@/components/character-card-menus'
import { CharacterView } from '@/components/character-view'
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type {
  AchievementSlugSourceRow,
  CharacterAchievementsResponse,
  PublicCharacter,
} from '@/lib/characterProfileTypes'
import { publicCharacterPath } from '@/lib/routes'

export default function PublicCharacterPage() {
  const t = useTranslations('characterPublic')
  const params = useParams()
  const router = useRouter()
  const pathname = usePathname()
  const idParam = params.id as string
  const { data: session } = authClient.useSession()

  const [character, setCharacter] = useState<PublicCharacter | null>(null)
  const [rawAchievements, setRawAchievements] = useState<AchievementSlugSourceRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [canEdit, setCanEdit] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function run() {
      setError(null)
      const decoded = (() => {
        try {
          return decodeURIComponent(idParam)
        } catch {
          return idParam
        }
      })()

      const byId = await api<PublicCharacter>(
        `/characters/${encodeURIComponent(decoded)}`,
      )
      if (cancelled) return
      if (byId.data) {
        const canonical = publicCharacterPath(byId.data.id)
        if (pathname !== canonical) {
          router.replace(canonical)
        }
        setCharacter(byId.data)
        return
      }

      const byName = await api<PublicCharacter>(
        `/characters/lookup?name=${encodeURIComponent(decoded)}`,
      )
      if (cancelled) return
      if (byName.data) {
        router.replace(publicCharacterPath(byName.data.id))
        return
      }

      setError(byId.error ?? 'not_found')
      setCharacter(null)
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [idParam, router, pathname])

  useEffect(() => {
    if (!character?.id) {
      setRawAchievements([])
      return
    }
    let cancelled = false
    void (async () => {
      const res = await api<CharacterAchievementsResponse>(
        `/characters/${encodeURIComponent(character.id)}/achievements`,
      )
      if (cancelled) return
      setRawAchievements(res.data?.slugSources ?? [])
    })()
    return () => {
      cancelled = true
    }
  }, [character?.id])

  useEffect(() => {
    if (!session?.user || !character) {
      setCanEdit(false)
      return
    }
    let cancelled = false
    void (async () => {
      const res = await api<{ characters: { id: string }[] }>('/me/characters')
      if (cancelled) return
      const mine = res.data?.characters?.some((c) => c.id === character.id)
      setCanEdit(Boolean(mine))
    })()
    return () => {
      cancelled = true
    }
  }, [session?.user, character])

  if (error) {
    return (
      <div className="mx-auto max-w-lg">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{t('notFoundTitle')}</CardTitle>
            <CardDescription>
              {t('notFoundDescription')}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  if (!character) {
    return <p className="text-muted-foreground animate-pulse">{t('loading')}</p>
  }

  const cardModel: CharacterCardModel = {
    id: character.id,
    name: character.name,
    world: character.world,
    level: character.level,
    vocation: character.vocation,
    sex: character.sex,
    achievementPoints: character.achievementPoints,
    bossPoints: character.bossPoints,
    huntingTaskPoints: character.huntingTaskPoints,
    charmPointsTotal: character.charmPointsTotal,
    animusMasteries: character.animusMasteries,
    outfit: character.outfit,
    pointStatSnapshot: character.pointStatSnapshot,
    completeness: character.completeness,
  }

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6 md:space-y-8 lg:space-y-10">
      <CharacterView
        character={character}
        achievements={rawAchievements}
        variant="full"
        hideOutfitCard
        overviewMenu={
          <CharacterCardPublicMenu character={cardModel} canEdit={canEdit} />
        }
      />
    </div>
  )
}
