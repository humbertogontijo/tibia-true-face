'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link, useRouter } from '@/i18n/navigation'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import {
  CharacterSearchInput,
  type CharacterSearchHit,
} from '@/components/character-search-input'
import { publicCharacterPath } from '@/lib/routes'

export default function CharactersIndexPage() {
  const t = useTranslations('charactersPage')
  const tc = useTranslations('charSearch')
  const router = useRouter()
  const [characterId, setCharacterId] = useState<string | null>(null)

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
      />
      <CharacterSearchInput
        label={t('findLabel')}
        valueId={characterId}
        onValueIdChange={setCharacterId}
        placeholder={tc('placeholder')}
        onPick={(hit: CharacterSearchHit) => {
          router.push(publicCharacterPath(hit.id))
        }}
      />
      <Button
        type="button"
        disabled={!characterId}
        onClick={() => {
          if (characterId) router.push(publicCharacterPath(characterId))
        }}
        size="lg"
        className="w-full sm:w-auto"
      >
        {t('openProfile')}
      </Button>
      <div className="space-y-2 border-t-2 border-border/80 pt-6">
        <p className="font-sans text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {t('moreTools')}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/bazaar">{t('linkBazaar')}</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/statistics">{t('linkStatistics')}</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/compare">{t('linkCompare')}</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
