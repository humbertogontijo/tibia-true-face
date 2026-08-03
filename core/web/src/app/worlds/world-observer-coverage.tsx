'use client'

import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import type { ObserverWorldCoverageDto } from '@/lib/observer-coverage'
import { cn } from '@/lib/utils'

function StatusBadge({
  ok,
  okLabel,
  badLabel,
}: {
  ok: boolean
  okLabel: string
  badLabel: string
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'font-normal',
        ok
          ? 'border-emerald-600/40 text-emerald-800 dark:text-emerald-300'
          : 'border-amber-600/40 text-amber-900 dark:text-amber-200',
      )}
    >
      {ok ? okLabel : badLabel}
    </Badge>
  )
}

export function WorldObserverCoverage({
  worldName,
  coverage,
}: {
  worldName: string
  coverage: ObserverWorldCoverageDto
}) {
  const t = useTranslations('worlds')
  const full = coverage.mwcTracked && coverage.raidTracked
  const bootLabel = !coverage.mwcTracked
    ? t('coverageBootNa')
    : coverage.bootDetectedAt
      ? t('coverageBootDetected')
      : t('coverageBootPending')

  return (
    <div className="space-y-3 border-t border-border/60 pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t('coverageTitle')}
        </p>
        {full ? (
          <Badge variant="secondary" className="font-normal">
            {t('coverageFull')}
          </Badge>
        ) : (
          <Badge variant="outline" className="font-normal text-amber-900 dark:text-amber-200">
            {t('coverageIncomplete')}
          </Badge>
        )}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <li className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">{t('coverageMwc')}</span>
          <StatusBadge
            ok={coverage.mwcTracked}
            okLabel={t('coverageYes')}
            badLabel={t('coverageNo')}
          />
        </li>
        <li className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">{t('coverageRaids')}</span>
          <StatusBadge
            ok={coverage.raidTracked}
            okLabel={t('coverageYes')}
            badLabel={t('coverageNo')}
          />
        </li>
        <li className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">{t('coverageBoot')}</span>
          <Badge variant="outline" className="font-normal">
            {bootLabel}
          </Badge>
        </li>
      </ul>

      {!coverage.raidTracked ? (
        <p className="text-[11px] text-muted-foreground">{t('coverageRaidHint')}</p>
      ) : null}

      {full ? (
        <p className="text-sm text-muted-foreground">
          {t('coverageOkBody', { world: worldName })}
        </p>
      ) : (
        <Alert>
          <AlertTitle>{t('coverageHelpTitle')}</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{t('coverageHelpBody', { world: worldName })}</p>
            <p>
              <Link
                href="/account"
                className="font-medium text-foreground underline underline-offset-4"
              >
                {t('coverageHelpLink')}
              </Link>
            </p>
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}
