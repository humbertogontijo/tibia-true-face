'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { formatAuctionCompareSubjectId } from '@tibia-true-face/shared'
import { useRouter } from '@/i18n/navigation'
import type { CharacterCardModel } from '@/components/character-card-types'
import { ComparePickerDialog } from '@/components/compare-picker-dialog'
import { MeatballMenu } from '@/components/meatball-menu'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import {
  accountCharacterEditPath,
  compareCharactersPath,
  publicCharacterPath,
  tibiaOfficialBazaarAuctionUrl,
} from '@/lib/routes'

function useCompareSubject(character: CharacterCardModel, auctionId?: number) {
  if (!character.id.startsWith('auction-')) {
    return { id: character.id, name: character.name }
  }
  if (auctionId != null) {
    return { id: formatAuctionCompareSubjectId(auctionId), name: character.name }
  }
  return null
}

export function CharacterCardAccountMenu({
  character,
}: {
  character: CharacterCardModel
}) {
  const t = useTranslations('menus')
  const router = useRouter()
  const comparePath = compareCharactersPath(character.id)
  const [compareOpen, setCompareOpen] = useState(false)
  const compareSubject = useCompareSubject(character)

  return (
    <>
      <MeatballMenu aria-label={t('actionsFor', { name: character.name })}>
        <DropdownMenuItem
          onClick={() => router.push(accountCharacterEditPath(character.id))}
        >
          {t('manageCharacter')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push(comparePath)}>
          {t('compareAchievements')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setCompareOpen(true)}>
          {t('compareWithOther')}
        </DropdownMenuItem>
      </MeatballMenu>
      {compareSubject ? (
        <ComparePickerDialog
          open={compareOpen}
          onOpenChange={setCompareOpen}
          fixedSubject={compareSubject}
        />
      ) : null}
    </>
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
  const comparePath = compareCharactersPath(character.id)
  const [compareOpen, setCompareOpen] = useState(false)
  const compareSubject = useCompareSubject(character)

  return (
    <>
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
        <DropdownMenuItem onClick={() => setCompareOpen(true)}>
          {t('compareWithOther')}
        </DropdownMenuItem>
      </MeatballMenu>
      {compareSubject ? (
        <ComparePickerDialog
          open={compareOpen}
          onOpenChange={setCompareOpen}
          fixedSubject={compareSubject}
        />
      ) : null}
    </>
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
  const compareSubject = useCompareSubject(character, auctionId)
  const comparePath =
    compareSubject != null ? compareCharactersPath(compareSubject.id) : null
  const [compareOpen, setCompareOpen] = useState(false)

  return (
    <>
      <MeatballMenu aria-label={t('actionsFor', { name: character.name })}>
        {linkedCharacterId ? (
          <DropdownMenuItem
            onClick={() => router.push(publicCharacterPath(linkedCharacterId))}
          >
            {t('openCharacterPage')}
          </DropdownMenuItem>
        ) : null}
        {comparePath ? (
          <DropdownMenuItem onClick={() => router.push(comparePath)}>
            {t('compareAchievements')}
          </DropdownMenuItem>
        ) : null}
        {compareSubject ? (
          <DropdownMenuItem onClick={() => setCompareOpen(true)}>
            {t('compareWithOther')}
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
      {compareSubject ? (
        <ComparePickerDialog
          open={compareOpen}
          onOpenChange={setCompareOpen}
          fixedSubject={compareSubject}
        />
      ) : null}
    </>
  )
}
