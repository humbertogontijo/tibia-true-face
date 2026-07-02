'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { api } from '@/lib/api'
import type { PublicCharacter } from '@/lib/characterProfileTypes'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'

export type CharacterSearchHit = {
  id: string
  name: string
}

type SearchResponse = { characters: CharacterSearchHit[] }

export type CharacterSearchInputProps = {
  id?: string
  label?: React.ReactNode
  valueId: string | null
  onValueIdChange: (id: string | null) => void
  /** Called when the user picks a row from the suggestion list (not on blur-resolve). */
  onPick?: (hit: CharacterSearchHit) => void
  placeholder?: string
  className?: string
  inputClassName?: string
}

export function CharacterSearchInput({
  id: inputIdProp,
  label,
  valueId,
  onValueIdChange,
  onPick,
  placeholder: placeholderProp,
  className,
  inputClassName,
}: CharacterSearchInputProps) {
  const t = useTranslations('charSearch')
  const placeholder = placeholderProp ?? t('placeholder')
  const reactId = useId()
  const baseId = inputIdProp ?? `char-search-${reactId}`
  const listId = `${baseId}-list`

  const [inputValue, setInputValue] = useState('')
  const [open, setOpen] = useState(false)
  const [hits, setHits] = useState<CharacterSearchHit[]>([])
  const [loading, setLoading] = useState(false)
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchGenerationRef = useRef(0)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (valueId == null) return
    let cancelled = false
    void (async () => {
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
    const t = q.trim()
    const generation = ++searchGenerationRef.current
    if (!t) {
      setHits([])
      setLoading(false)
      return
    }
    setLoading(true)
    const res = await api<SearchResponse>(
      `/characters/search?q=${encodeURIComponent(t)}`,
    )
    if (generation !== searchGenerationRef.current) return
    setLoading(false)
    setHits(res.data?.characters ?? [])
  }

  async function tryResolveFreeText(raw: string) {
    const t = raw.trim()
    if (!t) {
      onValueIdChange(null)
      return
    }
    const byId = await api<PublicCharacter>(`/characters/${encodeURIComponent(t)}`)
    if (byId.data) {
      onValueIdChange(byId.data.id)
      setInputValue(byId.data.name)
      return
    }
    const byName = await api<PublicCharacter>(
      `/characters/lookup?name=${encodeURIComponent(t)}`,
    )
    if (byName.data) {
      onValueIdChange(byName.data.id)
      setInputValue(byName.data.name)
      return
    }
    onValueIdChange(null)
    setInputValue(t)
  }

  function pick(hit: CharacterSearchHit) {
    onPick?.(hit)
    onValueIdChange(hit.id)
    setInputValue(hit.name)
    setOpen(false)
    setHits([])
  }

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <Field orientation="vertical" className="gap-2">
      {label ? (
        <FieldLabel htmlFor={baseId}>{label}</FieldLabel>
      ) : null}
      <Input
        id={baseId}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        value={inputValue}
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
          if (e.key === 'Escape') {
            setOpen(false)
          }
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
                  <li key={h.id}>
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
                      <span>{h.name}</span>
                      <span className="font-mono text-xs">{h.id}</span>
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
