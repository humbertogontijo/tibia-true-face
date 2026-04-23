'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

type LazyMountWhenVisibleProps = {
  children: ReactNode
  className?: string
  /** Shown until the region intersects the viewport (SSR + off-screen). */
  fallback?: ReactNode
  /**
   * Passed to IntersectionObserver; expands the viewport so content mounts shortly before scroll.
   * @default '240px 0px'
   */
  rootMargin?: string
}

/**
 * Defers mounting `children` until the wrapper intersects the viewport.
 * After the first intersection, children stay mounted (avoids destroying canvas / blob work when scrolling).
 */
export function LazyMountWhenVisible({
  children,
  className,
  fallback,
  rootMargin = '240px 0px',
}: LazyMountWhenVisibleProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const el = rootRef.current
    if (!el || mounted) return

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setMounted(true)
        }
      },
      { root: null, rootMargin, threshold: 0 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [mounted, rootMargin])

  return (
    <div ref={rootRef} className={cn(className)}>
      {mounted
        ? children
        : (fallback ?? (
            <div
              className="min-h-[9rem] w-full animate-pulse rounded-md bg-muted/50 sm:min-h-[12rem]"
              aria-hidden
            />
          ))}
    </div>
  )
}
