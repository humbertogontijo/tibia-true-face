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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
                <li
                  key={slug}
                  className="rounded-md border border-border/80 bg-muted/20 px-3 py-2 text-sm"
                >
                  <div className="font-medium text-foreground">{e.name}</div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <Label className="text-xs">Step</Label>
                      <select
                        className="mt-0.5 flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                        value={e.step}
                        onChange={(ev) =>
                          updateEntry(slug, {
                            step: Number(ev.target.value) as (typeof e)['step'],
                          })
                        }
                      >
                        {BESTIARY_STEP_ORDER.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">Kills</Label>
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
                      <label className="flex cursor-pointer items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={e.masteryUnlocked}
                          onChange={(ev) =>
                            updateEntry(slug, { masteryUnlocked: ev.target.checked })
                          }
                        />
                        Mastery
                      </label>
                    </div>
                  </div>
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
                <li
                  key={slug}
                  className="rounded-md border border-border/80 bg-muted/20 px-3 py-2 text-sm"
                >
                  <div className="font-medium text-foreground">{e.name}</div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <Label className="text-xs">Step</Label>
                      <select
                        className="mt-0.5 flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                        value={e.step}
                        onChange={(ev) =>
                          updateEntry(slug, {
                            step: Number(ev.target.value) as (typeof e)['step'],
                          })
                        }
                      >
                        {BOSSTIARY_STEP_ORDER.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">Kills</Label>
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
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
