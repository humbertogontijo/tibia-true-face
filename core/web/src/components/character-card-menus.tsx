'use client'

import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import type { CharacterCardModel } from '@/components/character-card-types'
import { MeatballMenu } from '@/components/meatball-menu'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import {
  accountCharacterEditPath,
  publicCharacterPath,
  tibiaOfficialBazaarAuctionUrl,
} from '@/lib/routes'

export function CharacterCardAccountMenu({
  character,
}: {
  character: CharacterCardModel
}) {
  const t = useTranslations('menus')
  const router = useRouter()
  const comparePath = `/compare?a=${encodeURIComponent(character.id)}`
  return (
    <MeatballMenu aria-label={t('actionsFor', { name: character.name })}>
      <DropdownMenuItem
        onClick={() => router.push(accountCharacterEditPath(character.id))}
      >
        {t('manageCharacter')}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => router.push(comparePath)}>
        {t('compareAchievements')}
      </DropdownMenuItem>
    </MeatballMenu>
  )
}

export function CharacterCardPublicMenu({
  character,
  canEdit,
}: {
  character: CharacterCardModel
  canEdit: boolean
}) {
  const t = useTranslations('menus')
  const router = useRouter()
  const comparePath = `/compare?a=${encodeURIComponent(character.id)}`
  return (
    <MeatballMenu aria-label={t('actionsFor', { name: character.name })}>
      {canEdit ? (
        <DropdownMenuItem
          onClick={() => router.push(accountCharacterEditPath(character.id))}
        >
          {t('editCharacter')}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem onClick={() => router.push(comparePath)}>
        {t('compareAchievements')}
      </DropdownMenuItem>
    </MeatballMenu>
  )
}

export function CharacterCardBazaarMenu({
  character,
  auctionId,
  linkedCharacterId,
}: {
  character: CharacterCardModel
  auctionId: number
  /** When set, enables profile/compare actions that need a character snowflake id. */
  linkedCharacterId: string | null
}) {
  const t = useTranslations('menus')
  const router = useRouter()
  const comparePath =
    linkedCharacterId != null
      ? `/compare?a=${encodeURIComponent(linkedCharacterId)}`
      : null
  return (
    <MeatballMenu aria-label={t('actionsFor', { name: character.name })}>
      {linkedCharacterId ? (
        <DropdownMenuItem
          onClick={() => router.push(publicCharacterPath(linkedCharacterId))}
        >
          {t('openCharacterPage')}
        </DropdownMenuItem>
      ) : null}
      {linkedCharacterId && comparePath ? (
        <DropdownMenuItem onClick={() => router.push(comparePath)}>
          {t('compareAchievements')}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem
        onClick={() =>
          window.open(tibiaOfficialBazaarAuctionUrl(auctionId), '_blank')
        }
      >
        {t('viewOnTibia')}
      </DropdownMenuItem>
    </MeatballMenu>
  )
}
