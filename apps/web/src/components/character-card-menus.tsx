'use client'

import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { Menu } from '@base-ui/react/menu'
import type { CharacterCardModel } from '@/components/character-card-types'
import { MeatballMenu, menuItemClass } from '@/components/meatball-menu'
import {
  accountCharacterEditPath,
  publicCharacterPath,
  tibiaOfficialBazaarAuctionUrl,
} from '@/lib/routes'
import { cn } from '@/lib/utils'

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
      <Menu.Item
        className={cn(menuItemClass)}
        onClick={() => router.push(accountCharacterEditPath(character.id))}
      >
        {t('manageCharacter')}
      </Menu.Item>
      <Menu.Item
        className={cn(menuItemClass)}
        onClick={() => router.push(comparePath)}
      >
        {t('compareAchievements')}
      </Menu.Item>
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
        <Menu.Item
          className={cn(menuItemClass)}
          onClick={() => router.push(accountCharacterEditPath(character.id))}
        >
          {t('editCharacter')}
        </Menu.Item>
      ) : null}
      <Menu.Item
        className={cn(menuItemClass)}
        onClick={() => router.push(comparePath)}
      >
        {t('compareAchievements')}
      </Menu.Item>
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
        <Menu.Item
          className={cn(menuItemClass)}
          onClick={() => router.push(publicCharacterPath(linkedCharacterId))}
        >
          {t('openCharacterPage')}
        </Menu.Item>
      ) : null}
      {linkedCharacterId && comparePath ? (
        <Menu.Item
          className={cn(menuItemClass)}
          onClick={() => router.push(comparePath)}
        >
          {t('compareAchievements')}
        </Menu.Item>
      ) : null}
      <Menu.Item
        className={cn(menuItemClass)}
        onClick={() =>
          window.open(tibiaOfficialBazaarAuctionUrl(auctionId), '_blank')
        }
      >
        {t('viewOnTibia')}
      </Menu.Item>
    </MeatballMenu>
  )
}
