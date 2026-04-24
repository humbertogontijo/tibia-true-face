'use client'

import { useMemo } from 'react'
import {
  BESTIARY_STEP_ORDER,
  BOSSTIARY_STEP_ORDER,
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
  type BestiaryProgress,
  type BosstiaryProgress,
} from '@tibiagram/shared'
import { BazaarCatalogMultiSelect } from '@/components/bazaar-catalog-multi-select'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

export type CatalogPickItem = { slug: string; name: string }

function bestiarySlugs(p: BestiaryProgress): string[] {
  return [...new Set(p.entries.map((e) => normalizeBestiaryEntrySlug(e)))].sort()
}

function bosstiarySlugs(p: BosstiaryProgress): string[] {
  return [...new Set(p.entries.map((e) => normalizeBosstiaryEntrySlug(e)))].sort()
}

export function BestiaryInputEditor(props: {
  value: BestiaryProgress
  onChange: (next: BestiaryProgress) => void
  items: readonly CatalogPickItem[]
  disabled?: boolean
}) {
  const { value, onChange, items, disabled } = props
  const nameBySlug = useMemo(() => new Map(items.map((i) => [i.slug, i.name])), [items])

  const slugs = useMemo(() => bestiarySlugs(value), [value])

  const setSlugs = (nextSlugs: string[]) => {
    const set = new Set(nextSlugs)
    const kept = value.entries.filter((e) => set.has(normalizeBestiaryEntrySlug(e)))
    const have = new Set(kept.map((e) => normalizeBestiaryEntrySlug(e)))
    const added = nextSlugs
      .filter((s) => !have.has(s))
      .map((slug) => ({
        slug,
        step: 0 as 0 | 1 | 2 | 3 | 4,
        kills: 0,
        name: nameBySlug.get(slug) ?? slug,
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
      [...value.entries].sort((a, b) =>
        normalizeBestiaryEntrySlug(a).localeCompare(normalizeBestiaryEntrySlug(b)),
      ),
    [value.entries],
  )

  return (
    <div className={cn('space-y-4', disabled && 'pointer-events-none opacity-60')}>
      <BazaarCatalogMultiSelect
        id="edit-bestiary-pick"
        label="Creatures"
        value={slugs}
        onChange={setSlugs}
        items={items}
        searchPlaceholder="Search creatures…"
      />
      {sortedEntries.length > 0 ? (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Set step (0–4), kills, and mastery for each creature. Data is stored as your character
            input and merged with any bazaar snapshot we have.
          </p>
          <ul className="space-y-3">
            {sortedEntries.map((e) => {
              const slug = normalizeBestiaryEntrySlug(e)
              return (
                <li key={slug}>
                  <Card>
                    <CardContent className="px-3 py-2">
                      <div className="font-medium text-foreground">{e.name}</div>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div>
                          <Label htmlFor={`${slug}-bestiary-step`}>
                            Step
                          </Label>
                          <div className="mt-0.5">
                            <Select
                              value={String(e.step)}
                              onValueChange={(v) =>
                                updateEntry(slug, {
                                  step: Number(v ?? 0) as (typeof e)['step'],
                                })
                              }
                            >
                              <SelectTrigger
                                id={`${slug}-bestiary-step`}
                                font="normal"
                                className="h-9"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent font="normal">
                                {BESTIARY_STEP_ORDER.map((s) => (
                                  <SelectItem key={s} value={String(s)}>
                                    {s}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div>
                          <Label>Kills</Label>
                          <Input
                            type="number"
                            min={0}
                            className="mt-0.5 h-9"
                            value={e.kills}
                            onChange={(ev) =>
                              updateEntry(slug, { kills: Math.max(0, Number(ev.target.value) || 0) })
                            }
                          />
                        </div>
                        <div className="flex items-end pb-0.5">
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id={`${slug}-bestiary-mastery`}
                              checked={e.masteryUnlocked}
                              onCheckedChange={(c) =>
                                updateEntry(slug, { masteryUnlocked: c === true })
                              }
                            />
                            <Label htmlFor={`${slug}-bestiary-mastery`} className="cursor-pointer text-xs">
                              Mastery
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
        </div>
      ) : null}
    </div>
  )
}

export function BosstiaryInputEditor(props: {
  value: BosstiaryProgress
  onChange: (next: BosstiaryProgress) => void
  items: readonly CatalogPickItem[]
  disabled?: boolean
}) {
  const { value, onChange, items, disabled } = props
  const nameBySlug = useMemo(() => new Map(items.map((i) => [i.slug, i.name])), [items])

  const slugs = useMemo(() => bosstiarySlugs(value), [value])

  const setSlugs = (nextSlugs: string[]) => {
    const set = new Set(nextSlugs)
    const kept = value.entries.filter((e) => set.has(normalizeBosstiaryEntrySlug(e)))
    const have = new Set(kept.map((e) => normalizeBosstiaryEntrySlug(e)))
    const added = nextSlugs
      .filter((s) => !have.has(s))
      .map((slug) => ({
        slug,
        step: 0 as 0 | 1 | 2 | 3,
        kills: 0,
        name: nameBySlug.get(slug) ?? slug,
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
      [...value.entries].sort((a, b) =>
        normalizeBosstiaryEntrySlug(a).localeCompare(normalizeBosstiaryEntrySlug(b)),
      ),
    [value.entries],
  )

  return (
    <div className={cn('space-y-4', disabled && 'pointer-events-none opacity-60')}>
      <BazaarCatalogMultiSelect
        id="edit-bosstiary-pick"
        label="Bosses"
        value={slugs}
        onChange={setSlugs}
        items={items}
        searchPlaceholder="Search bosses…"
      />
      {sortedEntries.length > 0 ? (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Set step (0–3) and kills. Stored as your input and merged with any bazaar snapshot.
          </p>
          <ul className="space-y-3">
            {sortedEntries.map((e) => {
              const slug = normalizeBosstiaryEntrySlug(e)
              return (
                <li key={slug}>
                  <Card>
                    <CardContent className="px-3 py-2">
                      <div className="font-medium text-foreground">{e.name}</div>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div>
                          <Label htmlFor={`${slug}-bosstiary-step`}>
                            Step
                          </Label>
                          <div className="mt-0.5">
                            <Select
                              value={String(e.step)}
                              onValueChange={(v) =>
                                updateEntry(slug, {
                                  step: Number(v ?? 0) as (typeof e)['step'],
                                })
                              }
                            >
                              <SelectTrigger
                                id={`${slug}-bosstiary-step`}
                                font="normal"
                                className="h-9"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent font="normal">
                                {BOSSTIARY_STEP_ORDER.map((s) => (
                                  <SelectItem key={s} value={String(s)}>
                                    {s}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div>
                          <Label>Kills</Label>
                          <Input
                            type="number"
                            min={0}
                            className="mt-0.5 h-9"
                            value={e.kills}
                            onChange={(ev) =>
                              updateEntry(slug, { kills: Math.max(0, Number(ev.target.value) || 0) })
                            }
                          />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
