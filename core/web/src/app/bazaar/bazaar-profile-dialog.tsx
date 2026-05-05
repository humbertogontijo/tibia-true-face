'use client'

import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import {
  AuctionView,
  type AuctionListingSnapshot,
} from '@/components/auction-view'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldDescription } from '@/components/ui/field'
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
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent
        className={cn(
          'flex max-h-[min(94vh,52rem)] w-[min(100vw-1rem,min(72rem,98vw))] max-w-[min(100vw-1rem,min(72rem,98vw))] translate-x-[-50%] translate-y-[-50%] flex-col gap-0 overflow-hidden border-0 bg-transparent p-0 shadow-none outline-none sm:max-h-[min(94vh,56rem)]',
          '[&>button.absolute]:hidden',
        )}
      >
        <Card className="flex h-full max-h-[min(94vh,52rem)] min-h-0 w-full flex-col gap-0 overflow-hidden py-0 sm:max-h-[min(94vh,56rem)] sm:gap-0 sm:py-0">
          <CardHeader className="border-b border-border/80 bg-muted/35 px-3 py-2 sm:px-4 sm:py-2.5">
            <DialogTitle className="text-base font-bold leading-tight text-primary sm:text-lg">
              {props.profileCharacter?.name ?? t('profileTitleFallback')}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {t('profileDescription')}
            </DialogDescription>
          </CardHeader>
          <CardContent className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-5 sm:py-4 md:px-6">
            {props.profileLoading ? (
              <FieldDescription className="animate-pulse text-sm">
                {t('pageLoading')}
              </FieldDescription>
            ) : props.profileError ? (
              <Alert variant="destructive">
                <AlertDescription>{props.profileError}</AlertDescription>
              </Alert>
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
            <Button
              type="button"
              variant="secondary"
              onClick={() => props.onOpenChange(false)}
            >
              {tc('close')}
            </Button>
          </CardFooter>
        </Card>
      </DialogContent>
    </Dialog>
  )
}
