'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import {
  BESTIARY_STEP_ORDER,
  BOSSTIARY_STEP_ORDER,
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
  type BestiaryProgress,
  type BosstiaryProgress,
} from '@tibia-true-face/shared'
import { BazaarCatalogMultiSelect } from '@/components/bazaar-catalog-multi-select'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { compareOrdinal } from '@/lib/ordinalStringCompare'
import { cn } from '@/lib/utils'

export type CatalogPickItem = { id: string; name: string }

function bestiarySlugs(p: BestiaryProgress): string[] {
  return [...new Set(p.entries.map((e) => normalizeBestiaryEntrySlug(e)))].sort()
}

function bosstiarySlugs(p: BosstiaryProgress): string[] {
  return [...new Set(p.entries.map((e) => normalizeBosstiaryEntrySlug(e)))].sort()
}

function CompendiumProgressCollapsible(props: {
  count: number
  hint: ReactNode
  children: ReactNode
}) {
  const { count, hint, children } = props
  const tc = useTranslations('compendiumInput')
  const [open, setOpen] = useState(false)
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="space-y-2">
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 w-full justify-between gap-2 sm:w-auto sm:justify-center"
        >
          <span className="truncate">
            {open
              ? tc('collapseProgressDetails')
              : tc('expandProgressDetails', { count })}
          </span>
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="max-h-[min(70vh,32rem)] space-y-3 overflow-y-auto overscroll-contain rounded-md border border-border/60 bg-muted/20 p-3 pr-2">
          {hint}
          {children}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

export function BestiaryInputEditor(props: {
  value: BestiaryProgress
  onChange: (next: BestiaryProgress) => void
  items: readonly CatalogPickItem[]
  disabled?: boolean
  /** Bazaar listing slugs — cannot remove from selection or edit progress here. */
  lockedIds?: ReadonlySet<string>
}) {
  const { value, onChange, items, disabled, lockedIds = new Set<string>() } = props
  const tc = useTranslations('compendiumInput')
  const tp = useTranslations('profile')
  const nameById = useMemo(() => new Map(items.map((i) => [i.id, i.name])), [items])

  const slugs = useMemo(() => bestiarySlugs(value), [value])

  const setSlugs = (nextSlugs: string[]) => {
    const next = new Set(nextSlugs)
    for (const e of value.entries) {
      const s = normalizeBestiaryEntrySlug(e)
      if (lockedIds.has(s)) next.add(s)
    }
    const set = next
    const kept = value.entries.filter((e) => set.has(normalizeBestiaryEntrySlug(e)))
    const have = new Set(kept.map((e) => normalizeBestiaryEntrySlug(e)))
    const added = [...set]
      .sort((a, b) => a.localeCompare(b))
      .filter((s) => !have.has(s))
      .map((slug) => ({
        slug,
        step: 0 as 0 | 1 | 2 | 3 | 4,
        kills: 0,
        masteryUnlocked: false,
      }))
    onChange({ entries: [...kept, ...added] })
  }

  const updateEntry = (slug: string, patch: Partial<(typeof value.entries)[0]>) => {
    onChange({
      entries: value.entries.map((e) =>
        normalizeBestiaryEntrySlug(e) === slug ? { ...e, ...patch } : e,
      ),
    })
  }

  const sortedEntries = useMemo(
    () =>
      [...value.entries].sort(
        (a, b) =>
          compareOrdinal(
            nameById.get(normalizeBestiaryEntrySlug(a)) ?? normalizeBestiaryEntrySlug(a),
            nameById.get(normalizeBestiaryEntrySlug(b)) ?? normalizeBestiaryEntrySlug(b),
          ) ||
          compareOrdinal(
            normalizeBestiaryEntrySlug(a),
            normalizeBestiaryEntrySlug(b),
          ),
      ),
    [value.entries, nameById],
  )

  return (
    <div className={cn('space-y-4', disabled && 'pointer-events-none opacity-60')}>
      <BazaarCatalogMultiSelect
        id="edit-bestiary-pick"
        label={tc('creatures')}
        value={slugs}
        onChange={setSlugs}
        items={items}
        searchPlaceholder={tc('searchCreatures')}
        lockedIds={lockedIds}
      />
      {sortedEntries.length > 0 ? (
        <CompendiumProgressCollapsible
          count={sortedEntries.length}
          hint={
            <p className="text-xs text-muted-foreground">{tc('bestiaryRowHint')}</p>
          }
        >
          <ul className="space-y-3">
            {sortedEntries.map((e) => {
              const slug = normalizeBestiaryEntrySlug(e)
              const rowLocked = lockedIds.has(slug)
              return (
                <li key={slug}>
                  <Card>
                    <CardContent className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="font-medium text-foreground">
                          {nameById.get(slug) ?? slug}
                        </div>
                        {rowLocked ? (
                          <span className="text-xs text-muted-foreground">{tc('lockedBazaarBadge')}</span>
                        ) : null}
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <Field orientation="vertical" className="gap-1">
                          <FieldLabel htmlFor={`${slug}-bestiary-step`}>
                            {tp('stepCol')}
                          </FieldLabel>
                          <Select
                            value={String(e.step)}
                            disabled={rowLocked}
                            onValueChange={(v) =>
                              updateEntry(slug, {
                                step: Number(v ?? 0) as (typeof e)['step'],
                              })
                            }
                          >
                            <SelectTrigger
                              id={`${slug}-bestiary-step`}
                              className="h-9"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {BESTIARY_STEP_ORDER.map((s) => (
                                <SelectItem key={s} value={String(s)}>
                                  {s}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </Field>
                        <Field orientation="vertical" className="gap-1">
                          <FieldLabel htmlFor={`${slug}-bestiary-kills`}>{tp('kills')}</FieldLabel>
                          <Input
                            id={`${slug}-bestiary-kills`}
                            type="number"
                            min={0}
                            className="h-9"
                            disabled={rowLocked}
                            value={e.kills}
                            onChange={(ev) =>
                              updateEntry(slug, { kills: Math.max(0, Number(ev.target.value) || 0) })
                            }
                          />
                        </Field>
                        <div className="flex items-end pb-0.5">
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id={`${slug}-bestiary-mastery`}
                              disabled={rowLocked}
                              checked={e.masteryUnlocked}
                              onCheckedChange={(c) =>
                                updateEntry(slug, { masteryUnlocked: c === true })
                              }
                            />
                            <Label htmlFor={`${slug}-bestiary-mastery`} className="cursor-pointer text-xs">
                              {tp('mastery')}
                            </Label>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              )
            })}
          </ul>
        </CompendiumProgressCollapsible>
      ) : null}
    </div>
  )
}

export function BosstiaryInputEditor(props: {
  value: BosstiaryProgress
  onChange: (next: BosstiaryProgress) => void
  items: readonly CatalogPickItem[]
  disabled?: boolean
  lockedIds?: ReadonlySet<string>
}) {
  const { value, onChange, items, disabled, lockedIds = new Set<string>() } = props
  const tc = useTranslations('compendiumInput')
  const tp = useTranslations('profile')
  const nameById = useMemo(() => new Map(items.map((i) => [i.id, i.name])), [items])

  const slugs = useMemo(() => bosstiarySlugs(value), [value])

  const setSlugs = (nextSlugs: string[]) => {
    const next = new Set(nextSlugs)
    for (const e of value.entries) {
      const s = normalizeBosstiaryEntrySlug(e)
      if (lockedIds.has(s)) next.add(s)
    }
    const set = next
    const kept = value.entries.filter((e) => set.has(normalizeBosstiaryEntrySlug(e)))
    const have = new Set(kept.map((e) => normalizeBosstiaryEntrySlug(e)))
    const added = [...set]
      .sort((a, b) => a.localeCompare(b))
      .filter((s) => !have.has(s))
      .map((slug) => ({
        slug,
        step: 0 as 0 | 1 | 2 | 3,
        kills: 0,
      }))
    onChange({ entries: [...kept, ...added] })
  }

  const updateEntry = (slug: string, patch: Partial<(typeof value.entries)[0]>) => {
    onChange({
      entries: value.entries.map((e) =>
        normalizeBosstiaryEntrySlug(e) === slug ? { ...e, ...patch } : e,
      ),
    })
  }

  const sortedEntries = useMemo(
    () =>
      [...value.entries].sort(
        (a, b) =>
          compareOrdinal(
            nameById.get(normalizeBosstiaryEntrySlug(a)) ?? normalizeBosstiaryEntrySlug(a),
            nameById.get(normalizeBosstiaryEntrySlug(b)) ?? normalizeBosstiaryEntrySlug(b),
          ) ||
          compareOrdinal(
            normalizeBosstiaryEntrySlug(a),
            normalizeBosstiaryEntrySlug(b),
          ),
      ),
    [value.entries, nameById],
  )

  return (
    <div className={cn('space-y-4', disabled && 'pointer-events-none opacity-60')}>
      <BazaarCatalogMultiSelect
        id="edit-bosstiary-pick"
        label={tc('bosses')}
        value={slugs}
        onChange={setSlugs}
        items={items}
        searchPlaceholder={tc('searchBosses')}
        lockedIds={lockedIds}
      />
      {sortedEntries.length > 0 ? (
        <CompendiumProgressCollapsible
          count={sortedEntries.length}
          hint={
            <p className="text-xs text-muted-foreground">{tc('bosstiaryRowHint')}</p>
          }
        >
          <ul className="space-y-3">
            {sortedEntries.map((e) => {
              const slug = normalizeBosstiaryEntrySlug(e)
              const rowLocked = lockedIds.has(slug)
              return (
                <li key={slug}>
                  <Card>
                    <CardContent className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="font-medium text-foreground">
                          {nameById.get(slug) ?? slug}
                        </div>
                        {rowLocked ? (
                          <span className="text-xs text-muted-foreground">{tc('lockedBazaarBadge')}</span>
                        ) : null}
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <Field orientation="vertical" className="gap-1">
                          <FieldLabel htmlFor={`${slug}-bosstiary-step`}>
                            {tp('stepCol')}
                          </FieldLabel>
                          <Select
                            value={String(e.step)}
                            disabled={rowLocked}
                            onValueChange={(v) =>
                              updateEntry(slug, {
                                step: Number(v ?? 0) as (typeof e)['step'],
                              })
                            }
                          >
                            <SelectTrigger
                              id={`${slug}-bosstiary-step`}
                              className="h-9"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {BOSSTIARY_STEP_ORDER.map((s) => (
                                <SelectItem key={s} value={String(s)}>
                                  {s}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </Field>
                        <Field orientation="vertical" className="gap-1">
                          <FieldLabel htmlFor={`${slug}-bosstiary-kills`}>{tp('kills')}</FieldLabel>
                          <Input
                            id={`${slug}-bosstiary-kills`}
                            type="number"
                            min={0}
                            className="h-9"
                            disabled={rowLocked}
                            value={e.kills}
                            onChange={(ev) =>
                              updateEntry(slug, { kills: Math.max(0, Number(ev.target.value) || 0) })
                            }
                          />
                        </Field>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              )
            })}
          </ul>
        </CompendiumProgressCollapsible>
      ) : null}
    </div>
  )
}
