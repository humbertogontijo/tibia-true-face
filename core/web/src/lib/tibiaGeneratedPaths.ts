import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { TIBIA_PUBLIC_ASSETS_VERSION } from '@/lib/tibiaPublicAssets'

export { TIBIA_PUBLIC_ASSETS_VERSION }

/**
 * Candidate roots for `public/<version>/…` (outfit PNGs, etc.) depending on `process.cwd()`
 * (e.g. `core/web`, monorepo root, or legacy `apps/web` layout).
 * TibiaWiki split JSON is shipped from `@tibia-true-face/tibia-wiki/generated/v1`, not under `public/`.
 */
export function tibiaPublicVersionRootCandidates(): readonly string[] {
  const cwd = process.cwd()
  const v = TIBIA_PUBLIC_ASSETS_VERSION
  return [
    join(cwd, 'public', v),
    join(cwd, 'core', 'web', 'public', v),
    join(cwd, 'apps', 'web', 'public', v),
  ] as const
}

function resolvePublicV1Root(): string {
  const candidates = tibiaPublicVersionRootCandidates()
  const hasOutfitAssets = (root: string) =>
    existsSync(join(root, 'outfits.json')) || existsSync(join(root, 'outfits'))

  for (const root of candidates) {
    if (hasOutfitAssets(root)) return root
  }

  const cwd = process.cwd()
  const v = TIBIA_PUBLIC_ASSETS_VERSION
  if (existsSync(join(cwd, 'core', 'web', 'package.json'))) {
    return join(cwd, 'core', 'web', 'public', v)
  }
  if (existsSync(join(cwd, 'apps', 'web', 'package.json'))) {
    return join(cwd, 'apps', 'web', 'public', v)
  }
  return candidates[0]!
}

const publicVersionRoot = (): string => resolvePublicV1Root()

/**
 * Transient Tibia client files for `core/web` `generate`: downloaded zip, unpacked `.dat`/`.spr`.
 * Removed after outfit PNG stills are generated.
 */
export function tibiaClientCacheDir(): string {
  return join(publicVersionRoot(), '.client-cache')
}

/** Outfit PNG stills root: e.g. `public/v1/outfits/128/1_1_3.png`. */
export function tibiaOutfitsGeneratedDir(): string {
  return join(publicVersionRoot(), 'outfits')
}
