'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { cn } from '@/lib/utils'

export type AchievementPasteEditorProps = {
  value: string
  onChange: (html: string) => void
  placeholder?: string
  className?: string
  /** Fixed height in approximate text rows (~1.25rem each); content scrolls inside */
  rows?: number
}

function isEffectivelyEmpty(html: string): boolean {
  if (!html.trim()) return true
  const stripped = html
    .replace(/<br\s*\/?>/gi, '')
    .replace(/<div><\/div>/gi, '')
    .replace(/<p><\/p>/gi, '')
    .replace(/\s|&nbsp;/g, '')
  return stripped.length === 0
}

/**
 * Rich paste target: browsers keep HTML from Tibia.com (tables, strong, images)
 * so the API parser can read structure. Plain text still works.
 */
export function AchievementPasteEditor({
  value,
  onChange,
  placeholder,
  className,
  rows = 14,
}: AchievementPasteEditorProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [showPlaceholder, setShowPlaceholder] = useState(() =>
    isEffectivelyEmpty(value),
  )

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (el.innerHTML === value) return
    el.innerHTML = value
    setShowPlaceholder(isEffectivelyEmpty(value))
  }, [value])

  const handleInput = useCallback(() => {
    const el = ref.current
    if (!el) return
    const html = el.innerHTML
    const next = isEffectivelyEmpty(html) ? '' : html
    setShowPlaceholder(next === '')
    onChange(next)
  }, [onChange])

  const boxH = rows * 1.25

  return (
    <div className="relative">
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        role="textbox"
        aria-multiline
        aria-placeholder={placeholder}
        data-slot="achievement-paste-editor"
        onInput={handleInput}
        className={cn(
          'w-full  border border-input bg-background px-3 py-2 text-sm shadow-sm',
          'ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          'overflow-auto',
          '[&_img]:max-h-4 [&_img]:inline [&_img]:align-text-bottom',
          '[&_table]:w-full [&_table]:border-collapse [&_table]:text-xs [&_td]:border [&_td]:border-border/40 [&_td]:p-0.5',
          className,
        )}
        style={{ height: `${boxH}rem` } satisfies CSSProperties}
      />
      {showPlaceholder && placeholder ? (
        <span
          className="pointer-events-none absolute left-3 top-2 max-w-[calc(100%-1.5rem)] text-sm text-muted-foreground"
          aria-hidden
        >
          {placeholder}
        </span>
      ) : null}
    </div>
  )
}
