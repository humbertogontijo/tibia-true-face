/**
 * Renders outfit frame groups as **PNG stills** (first animation phase only), matching
 * `modules/open-tibia-library/outfitImageGenerator.ts` sprite source.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { PNG } from 'pngjs'

import { Client } from '../../../modules/open-tibia-library/modules/client'
import { DatManager } from '../../../modules/open-tibia-library/modules/datFile/datManager'
import { InputFile } from '../../../modules/open-tibia-library/modules/fileHandlers/inputFile'
import { ImageGenerator } from '../../../modules/open-tibia-library/modules/imageGenerator/imageGenerator'
import { OtbManager } from '../../../modules/open-tibia-library/modules/otbFile/otbManager'
import { SpriteManager } from '../../../modules/open-tibia-library/modules/sprFile/spriteManager'
import { Sprite } from '../../../modules/open-tibia-library/modules/sprFile/sprite'
import {
  DatThingCategory,
  FrameGroupType,
  GameFeature,
} from '../../../modules/open-tibia-library/modules/constants/const'

/** Matches `Direction` order in `open-tibia-library` (pattern slot `x` in paths: 1–4). */
export type OutfitOrientation = 'north' | 'east' | 'south' | 'west'

/** Optional OpenTibia client feature flags (see `GameFeature`). */
export type GameClientFeatures = {
  extendedSprites?: boolean
  transparency?: boolean
  enhancedAnimations?: boolean
  idleAnimations?: boolean
}

export type GenerateOutfitPngStillsConfig = {
  /** Directory with exactly one `.dat` and one `.spr`. */
  clientDataDir: string
  /** Output root: PNGs at `<outDir>/<outfitId>/<z>_<y>_<x>.png`. */
  outDir: string
  /** Client protocol version (e.g. 1501). */
  clientVersion: number
  /** Prefer idle animation when possible (default: true). */
  preferIdle?: boolean
  /** Max outfit id to render (inclusive); default: all creatures in DAT. */
  lastOutfitId?: number
  /**
   * Only emit PNGs for these facings. Path `x` is 1=north … 4=west.
   * Default: all four orientations.
   */
  orientations?: OutfitOrientation[]
  features?: GameClientFeatures
}

function findSingleDatSpr(clientDir: string): { dat: string; spr: string } {
  const names = readdirSync(clientDir)
  const dats = names.filter((n) => n.toLowerCase().endsWith('.dat'))
  const sprs = names.filter((n) => n.toLowerCase().endsWith('.spr'))
  if (dats.length !== 1 || sprs.length !== 1) {
    throw new Error(
      `Expected exactly one .dat and one .spr in ${clientDir}; found ${dats.length} .dat, ${sprs.length} .spr`,
    )
  }
  return { dat: join(clientDir, dats[0]), spr: join(clientDir, sprs[0]) }
}

function spriteToRgba(sprite: Sprite): Buffer {
  const w = sprite.getWidth()
  const h = sprite.getHeight()
  const expected = w * h * 4
  const u8 = sprite.getPixels().getUint8Array()
  const raw = Buffer.alloc(expected)
  raw.set(u8.subarray(0, Math.min(u8.length, expected)), 0)
  return raw
}

function parseFramePath(file: string) {
  const m = file.match(/^outfits_anim\/(\d+)\/(\d+)_(\d+)_(\d+)_(\d+)(_template)?$/)
  if (!m) return null
  return {
    outfitId: m[1],
    phase: parseInt(m[2], 10),
    z: parseInt(m[3], 10),
    y: parseInt(m[4], 10),
    x: parseInt(m[5], 10),
    template: m[6] === '_template',
  }
}

function pngRelativePath(p: NonNullable<ReturnType<typeof parseFramePath>>): string {
  return join(
    p.outfitId,
    `${p.z}_${p.y}_${p.x}${p.template ? '_template' : ''}.png`,
  )
}

function groupKey(p: NonNullable<ReturnType<typeof parseFramePath>>): string {
  return `${p.outfitId}|${p.z}|${p.y}|${p.x}|${p.template}`
}

/** Path `x` is 1-based; aligns with `Direction`: North=0 … West=3 → file x = direction+1. */
function orientationFromPathX(pathX: number): OutfitOrientation | undefined {
  if (pathX < 1 || pathX > 4) return undefined
  return (['north', 'east', 'south', 'west'] as const)[pathX - 1]
}

const DEFAULT_ORIENTATIONS: readonly OutfitOrientation[] = [
  'north',
  'east',
  'south',
  'west',
]

function normalizeOrientations(orientations: OutfitOrientation[] | undefined): ReadonlySet<OutfitOrientation> {
  const list = orientations ?? [...DEFAULT_ORIENTATIONS]
  if (list.length === 0) {
    throw new Error('orientations must be non-empty (e.g. ["south"])')
  }
  return new Set(list)
}

function isOrientationIncluded(
  p: NonNullable<ReturnType<typeof parseFramePath>>,
  allowed: ReadonlySet<OutfitOrientation>,
): boolean {
  const o = orientationFromPathX(p.x)
  if (o === undefined) return true
  return allowed.has(o)
}

function rgbaToPngBuffer(rgba: Buffer, width: number, height: number): Buffer {
  const png = new PNG({ width, height })
  const expected = width * height * 4
  if (rgba.length < expected) {
    throw new Error(`RGBA buffer too small: ${rgba.length} < ${expected}`)
  }
  rgba.copy(png.data, 0, 0, expected)
  return PNG.sync.write(png)
}

function configureClient(client: Client, features: GameClientFeatures | undefined): void {
  const f = features ?? {}
  if (f.extendedSprites) {
    client.enableFeature(GameFeature.GameSpritesU32)
  }
  if (f.transparency) {
    client.enableFeature(GameFeature.GameSpritesAlphaChannel)
  }
  if (f.enhancedAnimations) {
    client.enableFeature(GameFeature.GameEnhancedAnimations)
  }
  if (f.idleAnimations) {
    client.enableFeature(GameFeature.GameIdleAnimations)
  }
}

/**
 * Writes PNG stills (first phase per `{z}_{y}_{x}` group) under `config.outDir/<outfitId>/`.
 */
export async function generateOutfitPngStills(config: GenerateOutfitPngStillsConfig): Promise<void> {
  const {
    clientDataDir: clientDir,
    outDir,
    clientVersion,
    preferIdle = true,
    lastOutfitId: lastOutfitIdOpt,
    orientations,
    features,
  } = config

  const orientationsAllowed = normalizeOrientations(orientations)

  mkdirSync(outDir, { recursive: true })

  const { dat: datPath, spr: sprPath } = findSingleDatSpr(clientDir)

  const client = new Client()
  client.setClientVersion(clientVersion)
  configureClient(client, features)

  const spriteManager = new SpriteManager(client)
  const sprBuf = readFileSync(sprPath)
  if (!spriteManager.loadSpr(new InputFile(new DataView(sprBuf.buffer, sprBuf.byteOffset, sprBuf.byteLength)))) {
    throw new Error(`Failed to load SPR: ${sprPath}`)
  }

  const datManager = new DatManager(client)
  const datBuf = readFileSync(datPath)
  if (!datManager.loadDat(new InputFile(new DataView(datBuf.buffer, datBuf.byteOffset, datBuf.byteLength)))) {
    throw new Error(`Failed to load DAT: ${datPath}`)
  }

  const otbManager = new OtbManager(client)
  const imageGenerator = new ImageGenerator(datManager, spriteManager, otbManager)

  /** Valid client outfit ids are indices `0 .. creatureSlots - 1` in the DAT creature category. */
  const creatureSlots = datManager.getCategory(DatThingCategory.ThingCategoryCreature).length
  const maxOutfitId = creatureSlots > 0 ? creatureSlots - 1 : -1
  const lastOutfitId =
    lastOutfitIdOpt !== undefined ? Math.min(maxOutfitId, lastOutfitIdOpt) : maxOutfitId

  for (let outfitId = 0; outfitId <= lastOutfitId; outfitId++) {
    if (outfitId % 50 === 0) {
      process.stdout.write(`\routfits ${outfitId}/${lastOutfitId}`)
    }

    let outfitSprites = null as ReturnType<ImageGenerator['generateOutfitAnimationImages']>
    if (preferIdle) {
      outfitSprites = imageGenerator.generateOutfitAnimationImages(outfitId, FrameGroupType.FrameGroupIdle)
    }
    if (!outfitSprites || outfitSprites.length === 0) {
      outfitSprites = imageGenerator.generateOutfitAnimationImages(outfitId, FrameGroupType.FrameGroupMoving)
    }
    if (!outfitSprites || outfitSprites.length === 0) {
      continue
    }

    const groups = new Map<string, { phase: number; sprite: Sprite; sampleFile: string }[]>()
    for (const { file, sprite } of outfitSprites) {
      const p = parseFramePath(file)
      if (!p) continue
      if (!isOrientationIncluded(p, orientationsAllowed)) continue
      const key = groupKey(p)
      const list = groups.get(key) ?? []
      list.push({ phase: p.phase, sprite, sampleFile: file })
      groups.set(key, list)
    }

    for (const [, list] of groups) {
      list.sort((a, b) => a.phase - b.phase)
      const firstSprite = list[0]!.sprite
      const w = firstSprite.getWidth()
      const h = firstSprite.getHeight()
      for (let i = 1; i < list.length; i++) {
        const s = list[i]!.sprite
        if (s.getWidth() !== w || s.getHeight() !== h) {
          throw new Error(`PNG frame size mismatch: ${w}x${h} vs ${s.getWidth()}x${s.getHeight()}`)
        }
      }
      const rgba = spriteToRgba(firstSprite)
      const pngBuf = rgbaToPngBuffer(rgba, w, h)
      const parsed = parseFramePath(list[0]!.sampleFile)!
      const rel = pngRelativePath(parsed)
      const full = join(outDir, rel)
      mkdirSync(dirname(full), { recursive: true })
      writeFileSync(full, pngBuf)
    }
  }

  process.stdout.write(`\rDone: ${outDir}\n`)
}
