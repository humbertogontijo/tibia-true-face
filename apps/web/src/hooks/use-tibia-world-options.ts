'use client'

import { useMemo } from 'react'

/**
 * World names from the server (`getTibiaWorldNameOptions` → layout props). Empty when
 * @tibia-true-face/tibia-data `generate` was not run or `worlds.json` is missing.
 */
export function useTibiaWorldOptions(ssrWorldNames: string[]): string[] {
  return useMemo(() => ssrWorldNames, [ssrWorldNames])
}
