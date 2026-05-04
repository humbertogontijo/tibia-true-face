'use client'

import { Dialog } from '@base-ui/react/dialog'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import {
  AuctionView,
  type AuctionListingSnapshot,
} from '@/components/auction-view'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/components/ui/card'
import type {
  AchievementSlugSourceRow,
  PublicCharacter,
} from '@/lib/characterProfileTypes'
import { publicCharacterPath } from '@/lib/routes'
import { cn } from '@/lib/utils'

export function BazaarProfileDialog(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profileLoading: boolean
  profileError: string | null
  profileCharacter: PublicCharacter | null
  rawProfileAchievements: AchievementSlugSourceRow[]
  profileListingAuction: AuctionListingSnapshot | null
}) {
  const t = useTranslations('bazaar')
  const tc = useTranslations('common')

  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop
          className={cn(
            'fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]',
            'data-[ending-style]:opacity-0 data-[starting-style]:opacity-0',
          )}
        />
        <Dialog.Popup
          className={cn(
            'fixed left-1/2 top-1/2 z-50 flex max-h-[min(94vh,52rem)] w-[min(100vw-1rem,min(72rem,98vw))] -translate-x-1/2 -translate-y-1/2 flex-col  bg-transparent p-0 shadow-none outline-none sm:max-h-[min(94vh,56rem)]',
            'data-[ending-style]:scale-95 data-[starting-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0',
          )}
        >
          <Card
            className="flex h-full max-h-[min(94vh,52rem)] min-h-0 w-full flex-col gap-0 overflow-hidden py-0 sm:max-h-[min(94vh,56rem)] sm:gap-0 sm:py-0"
          >
            <CardHeader className="border-b border-border/80 bg-muted/35 px-3 py-2 sm:px-4 sm:py-2.5">
              <Dialog.Title className="text-base font-bold leading-tight text-primary sm:text-lg">
                {props.profileCharacter?.name ?? t('profileTitleFallback')}
              </Dialog.Title>
              <Dialog.Description className="sr-only">{t('profileDescription')}</Dialog.Description>
            </CardHeader>
            <CardContent className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-5 sm:py-4 md:px-6">
              {props.profileLoading ? (
                <p className="text-sm text-muted-foreground animate-pulse">{t('pageLoading')}</p>
              ) : props.profileError ? (
                <p className="text-sm text-destructive">{props.profileError}</p>
              ) : props.profileCharacter ? (
                <AuctionView
                  character={props.profileCharacter}
                  achievements={props.rawProfileAchievements}
                  variant="full"
                  layout="dialog"
                  hideOutfitCard
                  listingAuction={props.profileListingAuction}
                />
              ) : null}
            </CardContent>
            <CardFooter className="flex flex-wrap items-center gap-2 border-t border-border/80 bg-muted/20 px-3 py-2 sm:px-4 sm:py-2.5">
              {props.profileCharacter ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={publicCharacterPath(props.profileCharacter.id)}>
                    {t('openCharacterPage')}
                  </Link>
                </Button>
              ) : null}
              <Button type="button" variant="secondary" onClick={() => props.onOpenChange(false)}>
                {tc('close')}
              </Button>
            </CardFooter>
          </Card>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
