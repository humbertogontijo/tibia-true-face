'use client'

import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import type { ObserverWorldCoverageDto } from '@/lib/observer-coverage'
import { cn } from '@/lib/utils'

function StatusBadge({
  ok,
  label,
}: {
  ok: boolean | 'partial'
  label: string
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'font-normal',
        ok === true &&
          'border-emerald-600/40 text-emerald-800 dark:text-emerald-300',
        ok === false &&
          'border-amber-600/40 text-amber-900 dark:text-amber-200',
        ok === 'partial' &&
          'border-border text-muted-foreground',
      )}
    >
      {label}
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
  // Live community assignment for this world (what connections poll right now).
  const full = coverage.mwcTracked && coverage.raidTracked

  // Boot is stored data, not assignment — show Detected whenever we have a timestamp.
  const bootLabel = coverage.bootDetectedAt
    ? t('coverageBootDetected')
    : coverage.mwcTracked
      ? t('coverageBootPending')
      : t('coverageBootNa')

  // MWC: live track vs leftover data from a past observation (e.g. boot still shown).
  const hasMwcData =
    coverage.bootDetectedAt != null || coverage.mwcObservedAt != null
  const mwcOk: boolean | 'partial' = coverage.mwcTracked
    ? true
    : hasMwcData
      ? 'partial'
      : false
  const mwcLabel = coverage.mwcTracked
    ? t('coverageYes')
    : hasMwcData
      ? t('coverageMwcDataOnly')
      : t('coverageNo')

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
          <StatusBadge ok={mwcOk} label={mwcLabel} />
        </li>
        <li className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">{t('coverageRaids')}</span>
          <StatusBadge
            ok={coverage.raidTracked}
            label={coverage.raidTracked ? t('coverageYes') : t('coverageNo')}
          />
        </li>
        <li className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">{t('coverageBoot')}</span>
          <Badge
            variant="outline"
            className={cn(
              'font-normal',
              coverage.bootDetectedAt
                ? 'border-emerald-600/40 text-emerald-800 dark:text-emerald-300'
                : 'border-border text-muted-foreground',
            )}
          >
            {bootLabel}
          </Badge>
        </li>
      </ul>

      {!coverage.mwcTracked && hasMwcData ? (
        <p className="text-[11px] text-muted-foreground">{t('coverageMwcDataOnlyHint')}</p>
      ) : null}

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
