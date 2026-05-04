import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { TIBIA_PUBLIC_ASSETS_VERSION } from '@/lib/tibiaPublicAssets'

export { TIBIA_PUBLIC_ASSETS_VERSION }

/**
 * Candidate roots for `public/<version>/…` (outfit PNGs, etc.) when cwd is `apps/web` or monorepo root.
 * TibiaWiki split JSON is shipped from `@tibia-true-face/tibia-wiki/generated/v1`, not under `public/`.
 */
export function tibiaPublicVersionRootCandidates(): readonly [string, string] {
  const cwd = process.cwd()
  return [
    join(cwd, 'public', TIBIA_PUBLIC_ASSETS_VERSION),
    join(cwd, 'apps', 'web', 'public', TIBIA_PUBLIC_ASSETS_VERSION),
  ] as const
}

function resolvePublicV1Root(): string {
  const [direct, nested] = tibiaPublicVersionRootCandidates()
  const hasOutfitAssets = (root: string) =>
    existsSync(join(root, 'outfits.json')) || existsSync(join(root, 'outfits'))

  if (hasOutfitAssets(direct)) return direct
  if (hasOutfitAssets(nested)) return nested
  if (existsSync(join(process.cwd(), 'apps', 'web', 'package.json'))) return nested
  return direct
}

const publicVersionRoot = (): string => resolvePublicV1Root()

/**
 * Transient Tibia client files for `apps/web` `generate`: downloaded zip, unpacked `.dat`/`.spr`.
 * Removed after outfit PNG stills are generated.
 */
export function tibiaClientCacheDir(): string {
  return join(publicVersionRoot(), '.client-cache')
}

/** Outfit PNG stills root: e.g. `public/v1/outfits/128/1_1_3.png`. */
export function tibiaOutfitsGeneratedDir(): string {
  return join(publicVersionRoot(), 'outfits')
}

