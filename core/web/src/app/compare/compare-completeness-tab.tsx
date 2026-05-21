'use client'

import { useTranslations } from 'next-intl'
import {
  formatCharacterCompletenessPct,
} from '@tibia-true-face/shared'
import type { CompareCompletenessBreakdown } from '@/lib/compareTypes'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

type MetricKey = keyof Pick<
  CompareCompletenessBreakdown,
  'bossPoints' | 'charmPointsTotal' | 'achievementPoints' | 'unlockedTitles'
>

const METRICS: {
  key: MetricKey
  labelKey: 'completenessBossPoints' | 'completenessCharmPoints' | 'completenessAchievementPoints' | 'completenessUnlockedTitles'
  weightKey?: 'completenessWeightAchievement' | 'completenessWeightTitles'
}[] = [
  { key: 'bossPoints', labelKey: 'completenessBossPoints' },
  { key: 'charmPointsTotal', labelKey: 'completenessCharmPoints' },
  {
    key: 'achievementPoints',
    labelKey: 'completenessAchievementPoints',
    weightKey: 'completenessWeightAchievement',
  },
  {
    key: 'unlockedTitles',
    labelKey: 'completenessUnlockedTitles',
    weightKey: 'completenessWeightTitles',
  },
]

function metricValue(
  side: CompareCompletenessBreakdown | null | undefined,
  key: MetricKey,
): number | null {
  if (!side) return null
  const v = side[key]
  if (v == null || !Number.isFinite(v)) return null
  return Math.max(0, Math.trunc(v))
}

function formatMetric(v: number | null): string {
  if (v == null) return '—'
  return v.toLocaleString()
}

function formatGap(a: number | null, b: number | null): { text: string; tone: 'neutral' | 'ahead' | 'behind' } {
  if (a == null || b == null) return { text: '—', tone: 'neutral' }
  const diff = b - a
  if (diff === 0) return { text: '0', tone: 'neutral' }
  const sign = diff > 0 ? '+' : ''
  return {
    text: `${sign}${diff.toLocaleString()}`,
    tone: diff > 0 ? 'behind' : 'ahead',
  }
}

function DuelBar({
  valueA,
  valueB,
  labelA,
  labelB,
}: {
  valueA: number | null
  valueB: number | null
  labelA: string
  labelB: string
}) {
  const a = valueA ?? 0
  const b = valueB ?? 0
  const total = a + b
  const pctA = total > 0 ? (a / total) * 100 : 50
  const pctB = total > 0 ? 100 - pctA : 50
  const show = valueA != null || valueB != null
  if (!show) return null

  return (
    <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-muted/60 ring-1 ring-border/40">
      <div
        className="h-full bg-primary/85 transition-[width]"
        style={{ width: `${pctA}%` }}
        title={labelA}
        aria-hidden
      />
      <div
        className="h-full bg-amber-500/75 dark:bg-amber-400/70 transition-[width]"
        style={{ width: `${pctB}%` }}
        title={labelB}
        aria-hidden
      />
    </div>
  )
}

export function CompareCompletenessTab({
  sideA,
  sideB,
  labelA,
  labelB,
  soloMode,
}: {
  sideA: CompareCompletenessBreakdown | null | undefined
  sideB?: CompareCompletenessBreakdown | null | undefined
  labelA: string
  labelB: string
  soloMode: boolean
}) {
  const t = useTranslations('comparePage')
  const ratioA = formatCharacterCompletenessPct(sideA?.ratio ?? null)
  const ratioB = formatCharacterCompletenessPct(sideB?.ratio ?? null)

  const hasAny =
    sideA?.ratio != null || sideB?.ratio != null || METRICS.some((m) => metricValue(sideA, m.key) != null)

  if (!hasAny) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('tabCompleteness')}</CardTitle>
          <CardDescription>{t('completenessEmpty')}</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const duelWinner =
    !soloMode && sideA?.ratio != null && sideB?.ratio != null
      ? sideA.ratio === sideB.ratio
        ? 'tie'
        : sideA.ratio > sideB.ratio
          ? 'a'
          : 'b'
      : null

  return (
    <Card className="overflow-hidden border-border/70">
      <CardHeader className="border-b border-border/50 bg-muted/20 pb-4">
        <CardTitle className="text-base font-bold tracking-tight">{t('tabCompleteness')}</CardTitle>
        <CardDescription className="max-w-prose text-sm leading-relaxed">
          {t('completenessTabIntro')}
        </CardDescription>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <div
            className={cn(
              'rounded-lg border px-3 py-2 tabular-nums',
              duelWinner === 'a'
                ? 'border-primary/50 bg-primary/10'
                : 'border-border/60 bg-background/80',
            )}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {labelA}
            </p>
            <p className="text-2xl font-bold text-foreground">{ratioA ?? '—'}</p>
          </div>
          {!soloMode ? (
            <>
              <span className="pb-2 text-sm font-bold uppercase tracking-widest text-muted-foreground">
                {t('vs')}
              </span>
              <div
                className={cn(
                  'rounded-lg border px-3 py-2 tabular-nums',
                  duelWinner === 'b'
                    ? 'border-amber-500/50 bg-amber-500/10 dark:border-amber-400/40 dark:bg-amber-400/10'
                    : 'border-border/60 bg-background/80',
                )}
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {labelB}
                </p>
                <p className="text-2xl font-bold text-foreground">{ratioB ?? '—'}</p>
              </div>
            </>
          ) : null}
        </div>
        {!soloMode && duelWinner != null ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {duelWinner === 'tie'
              ? t('completenessDuelTie')
              : duelWinner === 'a'
                ? t('completenessDuelAhead', { name: labelA })
                : t('completenessDuelAhead', { name: labelB })}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="p-0">
        <div className="w-full overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="min-w-[10rem]">{t('completenessColStat')}</TableHead>
                <TableHead className="min-w-[5rem] text-right tabular-nums">{labelA}</TableHead>
                {!soloMode ? (
                  <>
                    <TableHead className="min-w-[5rem] text-right tabular-nums">{labelB}</TableHead>
                    <TableHead className="min-w-[5rem] text-right tabular-nums">
                      {t('completenessColGap')}
                    </TableHead>
                  </>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {METRICS.map(({ key, labelKey, weightKey }) => {
                const va = metricValue(sideA, key)
                const vb = soloMode ? null : metricValue(sideB, key)
                const gap = formatGap(va, vb)
                return (
                  <TableRow key={key}>
                    <TableCell className="align-top">
                      <div className="font-medium">{t(labelKey)}</div>
                      {weightKey ? (
                        <div className="text-xs text-muted-foreground">{t(weightKey)}</div>
                      ) : null}
                      {!soloMode ? (
                        <DuelBar valueA={va} valueB={vb} labelA={labelA} labelB={labelB} />
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums align-top">
                      {formatMetric(va)}
                    </TableCell>
                    {!soloMode ? (
                      <>
                        <TableCell className="text-right tabular-nums align-top">
                          {formatMetric(vb)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            'text-right tabular-nums align-top font-medium',
                            gap.tone === 'ahead' && 'text-emerald-600 dark:text-emerald-400',
                            gap.tone === 'behind' && 'text-amber-700 dark:text-amber-400',
                          )}
                        >
                          {gap.text}
                          {gap.tone === 'behind' ? (
                            <span className="sr-only">{t('completenessGapBehind')}</span>
                          ) : gap.tone === 'ahead' ? (
                            <span className="sr-only">{t('completenessGapAhead')}</span>
                          ) : null}
                        </TableCell>
                      </>
                    ) : null}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
        <p className="border-t border-border/50 px-4 py-3 text-xs text-muted-foreground">
          {t('completenessFormulaHint')}
        </p>
      </CardContent>
    </Card>
  )
}
