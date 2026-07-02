'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { isAuctionCompareSubjectId } from '@tibia-true-face/shared'
import { api } from '@/lib/api'
import type { PublicCharacter } from '@/lib/characterProfileTypes'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'

export type CompareSubjectSearchHit = {
  id: string
  name: string
  kind: 'character' | 'bazaar'
  subtitle?: string | null
}

type SearchResponse = {
  characters: { id: string; name: string }[]
  bazaar: {
    id: string
    name: string
    world: string | null
    level: number | null
  }[]
}

type SubjectMetaResponse = { id: string; name: string; kind: 'character' | 'auction' }

export type CompareSubjectSearchInputProps = {
  id?: string
  label?: React.ReactNode
  valueId: string | null
  onValueIdChange: (id: string | null) => void
  onPick?: (hit: CompareSubjectSearchHit) => void
  placeholder?: string
  className?: string
  inputClassName?: string
  disabled?: boolean
}

function bazaarSubtitle(world: string | null, level: number | null): string | null {
  const parts: string[] = []
  if (world?.trim()) parts.push(world.trim())
  if (level != null) parts.push(`Lv ${level}`)
  return parts.length ? parts.join(' · ') : null
}

export function CompareSubjectSearchInput({
  id: inputIdProp,
  label,
  valueId,
  onValueIdChange,
  onPick,
  placeholder: placeholderProp,
  className,
  inputClassName,
  disabled = false,
}: CompareSubjectSearchInputProps) {
  const t = useTranslations('charSearch')
  const tb = useTranslations('comparePage')
  const placeholder = placeholderProp ?? t('placeholder')
  const reactId = useId()
  const baseId = inputIdProp ?? `compare-subject-search-${reactId}`
  const listId = `${baseId}-list`

  const [inputValue, setInputValue] = useState('')
  const [open, setOpen] = useState(false)
  const [hits, setHits] = useState<CompareSubjectSearchHit[]>([])
  const [loading, setLoading] = useState(false)
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchGenerationRef = useRef(0)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (valueId == null) {
      setInputValue('')
      return
    }
    let cancelled = false
    void (async () => {
      if (isAuctionCompareSubjectId(valueId)) {
        const res = await api<SubjectMetaResponse>(
          `/characters/compare-subject-meta?id=${encodeURIComponent(valueId)}`,
        )
        if (cancelled) return
        if (res.data) setInputValue(res.data.name)
        else setInputValue(valueId)
        return
      }
      const res = await api<PublicCharacter>(
        `/characters/${encodeURIComponent(valueId)}`,
      )
      if (cancelled) return
      if (res.data) setInputValue(res.data.name)
      else setInputValue(valueId)
    })()
    return () => {
      cancelled = true
    }
  }, [valueId])

  useEffect(() => {
    return () => {
      if (blurTimer.current) clearTimeout(blurTimer.current)
      if (searchTimer.current) clearTimeout(searchTimer.current)
    }
  }, [])

  function scheduleSearch(q: string) {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => {
      void runSearch(q)
    }, 250)
  }

  async function runSearch(q: string) {
    const trimmed = q.trim()
    const generation = ++searchGenerationRef.current
    if (!trimmed) {
      setHits([])
      setLoading(false)
      return
    }
    setLoading(true)
    const res = await api<SearchResponse>(
      `/characters/search?q=${encodeURIComponent(trimmed)}&includeBazaar=1`,
    )
    if (generation !== searchGenerationRef.current) return
    setLoading(false)
    const merged: CompareSubjectSearchHit[] = []
    for (const h of res.data?.characters ?? []) {
      merged.push({ id: h.id, name: h.name, kind: 'character' })
    }
    for (const h of res.data?.bazaar ?? []) {
      merged.push({
        id: h.id,
        name: h.name,
        kind: 'bazaar',
        subtitle: bazaarSubtitle(h.world, h.level),
      })
    }
    merged.sort((a, b) => a.name.localeCompare(b.name))
    setHits(merged.slice(0, 30))
  }

  async function tryResolveFreeText(raw: string) {
    const trimmed = raw.trim()
    if (!trimmed) {
      onValueIdChange(null)
      return
    }
    if (isAuctionCompareSubjectId(trimmed)) {
      const meta = await api<SubjectMetaResponse>(
        `/characters/compare-subject-meta?id=${encodeURIComponent(trimmed)}`,
      )
      if (meta.data) {
        onValueIdChange(meta.data.id)
        setInputValue(meta.data.name)
        return
      }
    }
    const byId = await api<PublicCharacter>(`/characters/${encodeURIComponent(trimmed)}`)
    if (byId.data) {
      onValueIdChange(byId.data.id)
      setInputValue(byId.data.name)
      return
    }
    const byName = await api<PublicCharacter>(
      `/characters/lookup?name=${encodeURIComponent(trimmed)}`,
    )
    if (byName.data) {
      onValueIdChange(byName.data.id)
      setInputValue(byName.data.name)
      return
    }
    await runSearch(trimmed)
    onValueIdChange(null)
    setInputValue(trimmed)
  }

  function pick(hit: CompareSubjectSearchHit) {
    onPick?.(hit)
    onValueIdChange(hit.id)
    setInputValue(hit.name)
    setOpen(false)
    setHits([])
  }

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <Field orientation="vertical" className="gap-2">
        {label ? <FieldLabel htmlFor={baseId}>{label}</FieldLabel> : null}
        <Input
          id={baseId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          value={inputValue}
          disabled={disabled}
          onChange={(e) => {
            const v = e.target.value
            setInputValue(v)
            if (!v.trim()) {
              onValueIdChange(null)
            } else if (valueId) {
              onValueIdChange(null)
            }
            setOpen(true)
            scheduleSearch(v)
          }}
          onFocus={() => {
            setOpen(true)
            if (inputValue.trim()) void runSearch(inputValue)
          }}
          onBlur={() => {
            blurTimer.current = setTimeout(() => {
              setOpen(false)
              void tryResolveFreeText(inputValue)
            }, 150)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false)
            if (e.key === 'Enter') {
              e.preventDefault()
              void tryResolveFreeText(inputValue)
              setOpen(false)
            }
          }}
          placeholder={placeholder}
          autoComplete="off"
          className={cn('text-sm', inputClassName)}
        />
        {loading ? (
          <FieldDescription className="text-xs">{t('searching')}</FieldDescription>
        ) : null}
        {open && hits.length > 0 ? (
          <div className="absolute left-0 right-0 z-[200] mt-1 w-full max-w-full">
            <Card className="gap-0 overflow-hidden py-0 sm:gap-0 sm:py-0">
              <ScrollArea className="max-h-60">
                <ul id={listId} role="listbox" className="p-1 text-sm">
                  {hits.map((h) => (
                    <li key={`${h.kind}-${h.id}`}>
                      <Button
                        type="button"
                        variant="ghost"
                        role="option"
                        className="h-auto w-full flex-col items-start gap-0.5 px-2 py-2 text-left"
                        onMouseDown={(e) => {
                          e.preventDefault()
                          pick(h)
                        }}
                      >
                        <span className="flex w-full items-center justify-between gap-2">
                          <span>{h.name}</span>
                          {h.kind === 'bazaar' ? (
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {tb('bazaarHitLabel')}
                            </span>
                          ) : null}
                        </span>
                        {h.subtitle ? (
                          <span className="text-xs text-muted-foreground">{h.subtitle}</span>
                        ) : (
                          <span className="font-mono text-xs text-muted-foreground">{h.id}</span>
                        )}
                      </Button>
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            </Card>
          </div>
        ) : null}
      </Field>
    </div>
  )
}
