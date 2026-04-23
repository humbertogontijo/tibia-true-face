/**
 * Client-side outfit coloring using base + `_template` PNGs (see
 * `packages/open-tibia-library/tools/colored-outfit-images-generator` and
 * `ImageGenerator.generateOutfitAnimationImages` layer `l === 1`).
 *
 * Addon pieces: OTClient composites multiple **pattern Y** layers (see
 * `edubart/otclient` `Creature::internalDrawOutfit`: `yPattern` = addon layer).
 */
import {
  type AddonLevel,
  type TibiaOutfitColors,
  tibiaPaletteIndexToRgb,
} from '@/lib/outfitLookTypes'

/** Matches `generateOutfitPngStills` / `tibiaGeneratedPaths` (`public/v1/outfits/…`). */
export const TIBIA_WEB_OUTFITS_PUBLIC_PREFIX = '/v1/outfits' as const

/**
 * Default preview: pattern `z=1`, south (`x=3`). `y` selects base vs addon layers (see
 * {@link outfitPatternYPathIndices}).
 * Path segment is `{z}_{y}_{x}` (1-based), matching emitted PNG names.
 */
export const TIBIA_V1_OUTFIT_PREVIEW_Z = 1
export const TIBIA_V1_OUTFIT_PREVIEW_X = 3

/**
 * 1-based `y` segment in `/v1/outfits/{id}/{z}_{y}_{x}.png` for each drawn layer.
 * OTClient: yPattern 0 = base → file y=1; addon1 → y=2; addon2 → y=3.
 */
export function outfitPatternYPathIndices(addons: AddonLevel): number[] {
  const ys: number[] = [1]
  if (addons === 1 || addons === 3) ys.push(2)
  if (addons === 2 || addons === 3) ys.push(3)
  return ys
}

export function tibiaV1OutfitAssetUrl(
  lookTypeId: number,
  opts: { template: boolean; z?: number; y: number; x?: number },
): string {
  const z = opts.z ?? TIBIA_V1_OUTFIT_PREVIEW_Z
  const x = opts.x ?? TIBIA_V1_OUTFIT_PREVIEW_X
  const stem = `${z}_${opts.y}_${x}${opts.template ? '_template' : ''}`
  return `${TIBIA_WEB_OUTFITS_PUBLIC_PREFIX}/${lookTypeId}/${stem}.png`
}

function tintRgb(
  colorIdx: number,
  ro: number,
  go: number,
  bo: number,
): { r: number; g: number; b: number } {
  const p = tibiaPaletteIndexToRgb(colorIdx)
  return {
    r: Math.max(0, Math.min(255, Math.floor((ro * p.r) / 255))),
    g: Math.max(0, Math.min(255, Math.floor((go * p.g) / 255))),
    b: Math.max(0, Math.min(255, Math.floor((bo * p.b) / 255))),
  }
}

/** Client sprites use magenta (#FF00FF) as transparent; some decoders leave it opaque. */
function isTransparentPixel(r: number, g: number, b: number, a: number): boolean {
  if (a === 0) return true
  return r === 255 && g === 0 && b === 255
}

const TEMPLATE_MASKS: { slot: keyof TibiaOutfitColors; rgb: readonly [number, number, number] }[] =
  [
    { slot: 'head', rgb: [255, 255, 0] },
    { slot: 'primary', rgb: [255, 0, 0] },
    { slot: 'secondary', rgb: [0, 255, 0] },
    { slot: 'detail', rgb: [0, 0, 255] },
  ]

/**
 * Map template RGB to a dye slot — **nearest** pure mask colour (OTClient-style dye channels).
 * When the nearest mask is ambiguous (large distance), fall back to **dominant-channel** rules so
 * grey edge pixels do not pick an arbitrary slot.
 */
const TEMPLATE_MASK_AMBIGUOUS_D2 = 120 * 120

function dominantTemplateSlot(tr: number, tg: number, tb: number): keyof TibiaOutfitColors | null {
  const sum = tr + tg + tb
  if (sum < 24) return null
  const rf = tr / sum
  const gf = tg / sum
  const bf = tb / sum
  if (rf > 0.36 && gf > 0.36 && bf < 0.3 && tr > 28 && tg > 28) return 'head'
  const maxc = Math.max(tr, tg, tb)
  if (maxc < 22) return null
  if (tr === maxc && tr >= tg + 12 && tr >= tb + 12) return 'primary'
  if (tg === maxc && tg >= tr + 12 && tg >= tb + 12) return 'secondary'
  if (tb === maxc && tb >= tr + 12 && tb >= tg + 12) return 'detail'
  return null
}

function classifyTemplateMask(tr: number, tg: number, tb: number): keyof TibiaOutfitColors | null {
  if (tr + tg + tb < 8) return null
  let best: keyof TibiaOutfitColors | null = null
  let bestD = Infinity
  for (const m of TEMPLATE_MASKS) {
    const dx = tr - m.rgb[0]
    const dy = tg - m.rgb[1]
    const dz = tb - m.rgb[2]
    const d = dx * dx + dy * dy + dz * dz
    if (d < bestD) {
      bestD = d
      best = m.slot
    }
  }
  if (best && bestD <= TEMPLATE_MASK_AMBIGUOUS_D2) return best
  return dominantTemplateSlot(tr, tg, tb) ?? best
}

/**
 * Applies template channel masks to a copy of `outfit` pixels (PHP `Outfitter::colorize`).
 * Yellow → head, red → primary (body), green → secondary (legs), blue → detail (feet).
 */
export function colorizeOutfitFromTemplate(
  outfit: ImageData,
  template: ImageData,
  colors: TibiaOutfitColors,
): ImageData {
  if (
    outfit.width !== template.width ||
    outfit.height !== template.height ||
    outfit.data.length !== template.data.length
  ) {
    return outfit
  }

  const out = new ImageData(
    new Uint8ClampedArray(outfit.data),
    outfit.width,
    outfit.height,
  )
  const d = out.data
  const t = template.data

  for (let i = 0; i < d.length; i += 4) {
    const tr = t[i]!
    const tg = t[i + 1]!
    const tb = t[i + 2]!
    const ta = t[i + 3]!

    let ro = d[i]!
    let go = d[i + 1]!
    let bo = d[i + 2]!
    const ao = d[i + 3]!

    if (isTransparentPixel(ro, go, bo, ao)) continue
    if (ta === 0 || isTransparentPixel(tr, tg, tb, ta)) continue

    // PHP `imagecolorat` equality; allow ±1 for canvas rounding.
    if (
      Math.abs(tr - ro) <= 1 &&
      Math.abs(tg - go) <= 1 &&
      Math.abs(tb - bo) <= 1
    ) {
      continue
    }

    const slot = classifyTemplateMask(tr, tg, tb)
    if (!slot) continue

    const idx = colors[slot]
    const tinted = tintRgb(idx, ro, go, bo)
    ro = tinted.r
    go = tinted.g
    bo = tinted.b

    d[i] = ro
    d[i + 1] = go
    d[i + 2] = bo
  }

  return out
}

/**
 * Porter–Duff “source over destination” for straight alpha ImageData of the same size.
 */
export function alphaCompositeOver(bottom: ImageData, top: ImageData): ImageData {
  if (bottom.width !== top.width || bottom.height !== top.height) {
    return bottom
  }
  const out = new ImageData(
    new Uint8ClampedArray(bottom.data),
    bottom.width,
    bottom.height,
  )
  const d = out.data
  const s = top.data
  for (let i = 0; i < d.length; i += 4) {
    const sr = s[i]!
    const sg = s[i + 1]!
    const sb = s[i + 2]!
    let sa = s[i + 3]!
    if (isTransparentPixel(sr, sg, sb, sa)) continue
    sa = sa / 255

    let dr = d[i]!
    let dg = d[i + 1]!
    let db = d[i + 2]!
    const da = d[i + 3]! / 255

    const oa = sa + da * (1 - sa)
    if (oa <= 0) {
      d[i + 3] = 0
      continue
    }
    const inv = 1 - sa
    dr = (sr * sa + dr * da * inv) / oa
    dg = (sg * sa + dg * da * inv) / oa
    db = (sb * sa + db * da * inv) / oa

    d[i] = Math.round(dr)
    d[i + 1] = Math.round(dg)
    d[i + 2] = Math.round(db)
    d[i + 3] = Math.round(oa * 255)
  }
  return out
}

export type BuildColorizedOutfitOptions = {
  /**
   * Tibia client mount id (wiki `mount_id`). When set, rider sprites use pattern `z=2` (see
   * OTClient `Creature::internalDrawOutfit`: mounted riders use `zPattern` 1 → path `z=2`),
   * and the mount creature is drawn underneath when `public/v1/outfits/{mountId}/…` exists.
   */
  mountId?: string | null
  /**
   * Pattern path segment `x` (1=north, 2=east, 3=south, 4=west). Default {@link TIBIA_V1_OUTFIT_PREVIEW_X}.
   */
  directionX?: number
}

/**
 * Load all addon Y-layers for the given pattern `z`, colorize each, composite bottom→top.
 * Returns null if the base layer pair cannot be loaded.
 */
async function buildColorizedOutfitLayers(
  lookTypeId: number,
  addons: AddonLevel,
  colors: TibiaOutfitColors,
  patternZ: number,
  patternX: number,
): Promise<ImageData | null> {
  const ys = outfitPatternYPathIndices(addons)
  let acc: ImageData | null = null

  for (const y of ys) {
    const baseUrl = tibiaV1OutfitAssetUrl(lookTypeId, {
      template: false,
      y,
      z: patternZ,
      x: patternX,
    })
    const tplUrl = tibiaV1OutfitAssetUrl(lookTypeId, {
      template: true,
      y,
      z: patternZ,
      x: patternX,
    })
    let baseImg: HTMLImageElement
    let tplImg: HTMLImageElement
    try {
      ;[baseImg, tplImg] = await Promise.all([
        loadImageElementDeduped(baseUrl),
        loadImageElementDeduped(tplUrl),
      ])
    } catch {
      if (!acc) return null
      continue
    }

    const baseData = imageElementToImageData(baseImg)
    const tplData = imageElementToImageData(tplImg)
    if (
      baseData.width !== tplData.width ||
      baseData.height !== tplData.height
    ) {
      if (!acc) return null
      continue
    }

    const colored = colorizeOutfitFromTemplate(baseData, tplData, colors)
    acc = acc ? alphaCompositeOver(acc, colored) : colored
  }

  return acc
}

async function tryLoadMountBaseImageData(
  mountNumericId: number,
  patternX: number,
): Promise<ImageData | null> {
  try {
    const url = tibiaV1OutfitAssetUrl(mountNumericId, {
      template: false,
      y: 1,
      z: TIBIA_V1_OUTFIT_PREVIEW_Z,
      x: patternX,
    })
    const img = await loadImageElementDeduped(url)
    return imageElementToImageData(img)
  } catch {
    return null
  }
}

/**
 * Load all addon Y-layers, colorize each, composite bottom→top. With `mountId`, uses rider
 * pattern `z=2` when assets exist, draws mount under the character, and falls back to `z=1`.
 */
export async function buildColorizedV1OutfitPreview(
  lookTypeId: number,
  addons: AddonLevel,
  colors: TibiaOutfitColors,
  options?: BuildColorizedOutfitOptions,
): Promise<ImageData | null> {
  const rawX = options?.directionX ?? TIBIA_V1_OUTFIT_PREVIEW_X
  const patternX = Math.min(4, Math.max(1, Math.floor(rawX)))

  const mountKey = options?.mountId?.trim() ?? ''
  const wantMount = mountKey.length > 0
  const mountNumeric = wantMount ? Number.parseInt(mountKey, 10) : NaN
  const mountIdValid = Number.isFinite(mountNumeric) && mountNumeric > 0

  let player: ImageData | null = null
  if (wantMount) {
    player = await buildColorizedOutfitLayers(lookTypeId, addons, colors, 2, patternX)
  }
  if (!player) {
    player = await buildColorizedOutfitLayers(lookTypeId, addons, colors, 1, patternX)
  }
  if (!player) return null

  if (!wantMount || !mountIdValid) return player

  const mountData = await tryLoadMountBaseImageData(mountNumeric, patternX)
  if (!mountData) return player

  const mountSized = resizeImageDataTo(mountData, player.width, player.height)
  return alphaCompositeOver(mountSized, player)
}

const inflightImageLoads = new Map<string, Promise<HTMLImageElement>>()

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.decoding = 'async'
  img.src = src
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`))
  })
  return img
}

/** Deduplicate concurrent loads of the same outfit asset URL (e.g. many cards mounting together). */
export function loadImageElementDeduped(src: string): Promise<HTMLImageElement> {
  let p = inflightImageLoads.get(src)
  if (!p) {
    p = loadImageElement(src).finally(() => {
      inflightImageLoads.delete(src)
    })
    inflightImageLoads.set(src, p)
  }
  return p
}

export function imageElementToImageData(img: HTMLImageElement): ImageData {
  const w = img.naturalWidth
  const h = img.naturalHeight
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('2d context unavailable')
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(img, 0, 0)
  return ctx.getImageData(0, 0, w, h)
}

/** Nearest-neighbour resize for compositing mount + rider sprites of different DAT sizes. */
export function resizeImageDataTo(src: ImageData, w: number, h: number): ImageData {
  if (src.width === w && src.height === h) return src
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('2d context unavailable')
  ctx.imageSmoothingEnabled = false
  const tmp = document.createElement('canvas')
  tmp.width = src.width
  tmp.height = src.height
  const tctx = tmp.getContext('2d')
  if (!tctx) throw new Error('2d context unavailable')
  tctx.putImageData(src, 0, 0)
  ctx.drawImage(tmp, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h)
}

export function imageDataToPngDataUrl(data: ImageData): string {
  const canvas = document.createElement('canvas')
  canvas.width = data.width
  canvas.height = data.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2d context unavailable')
  ctx.putImageData(data, 0, 0)
  return canvas.toDataURL('image/png')
}
