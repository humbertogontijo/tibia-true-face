'use client'

import { useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { accountCharacterEditPath } from '@/lib/routes'

/**
 * Old URL: /account/characters/:snowflakeId → redirects to /characters/:id/edit
 */
export default function LegacyAccountCharacterEditRedirect() {
  const t = useTranslations('legacy')
  const params = useParams()
  const router = useRouter()
  const characterId = params.characterId as string

  useEffect(() => {
    router.replace(accountCharacterEditPath(characterId))
  }, [characterId, router])

  return (
    <p className="text-muted-foreground animate-pulse">{t('redirecting')}</p>
  )
}
