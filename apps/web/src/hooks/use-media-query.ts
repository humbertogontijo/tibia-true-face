'use client'

import { useSyncExternalStore } from 'react'

/**
 * SSR-safe: server snapshot is `false` (mobile-first). Subscribes to `matchMedia` on the client.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(query)
      const handler = () => onChange()
      mq.addEventListener('change', handler)
      return () => mq.removeEventListener('change', handler)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}
