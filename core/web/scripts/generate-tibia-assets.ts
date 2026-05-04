#!/usr/bin/env bun
/**
 * Downloads Tibia client `.dat`/`.spr` into a transient cache dir, renders outfit PNG stills under
 * `public/v1/outfits/`, then deletes the cache dir.
 *
 * Requires `unzip` on PATH for the client download step.
 * Run: `bun run --cwd core/web generate`, or repo root `bun run generate:assets` (runs wiki + data `generate` in packages, then this, via Turbo).
 */
import { rmSync } from 'node:fs'

import { downloadTibiaClientDatSpr } from '@tibia-true-face/tibia-assets'
import { generateOutfitPngStills } from '@tibia-true-face/tibia-assets/generate-outfit-png-stills'
import { tibiaClientCacheDir, tibiaOutfitsGeneratedDir } from '../src/lib/tibiaGeneratedPaths'

const CLIENT_VERSION = 1501

async function main(): Promise<void> {
  const clientCacheDir = tibiaClientCacheDir()
  const outDir = tibiaOutfitsGeneratedDir()

  await downloadTibiaClientDatSpr({
    clientCacheDir,
    clientVersion: CLIENT_VERSION,
  })
  await generateOutfitPngStills({
    clientDataDir: clientCacheDir,
    outDir,
    clientVersion: CLIENT_VERSION,
  })
  rmSync(clientCacheDir, { recursive: true, force: true })
  process.stdout.write(`Removed client cache: ${clientCacheDir}\n`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
