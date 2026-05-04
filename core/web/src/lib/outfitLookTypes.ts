import rawTibiaWikiOutfits from '@tibia-true-face/tibia-wiki/generated/v1/outfits'

/**
 * Look type ids and labels for previews. Prefer local `/v1/outfits/{id}/{z}_{y}_{x}.png` with
 * `_template.png` colorization; `outfitImageUrl` is the static.tibia.com fallback (addon-specific
 * trade sprites).
 */
export function outfitNameToSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
}

export type OutfitRow = { name: string; male: number; female: number }

function outfitRowsFromTibiaWikiOutfitsJson(raw: unknown): OutfitRow[] {
  if (!Array.isArray(raw)) return []
  const rows: OutfitRow[] = []
  for (const o of raw) {
    if (!o || typeof o !== 'object') continue
    const r = o as Record<string, unknown>
    if (r.templateType !== 'Outfit') continue
    const name = String(r.name ?? '').trim()
    const male = Number(r.male_id)
    const female = Number(r.female_id)
    if (!name || !Number.isFinite(male) || !Number.isFinite(female)) continue
    rows.push({ name, male, female })
  }
  rows.sort((a, b) => a.name.localeCompare(b.name))
  return rows
}

/** From `@tibia-true-face/tibia-wiki/generated/v1/outfits`; sorted by name like the wiki catalog. */
export const OUTFIT_ROWS: OutfitRow[] = outfitRowsFromTibiaWikiOutfitsJson(rawTibiaWikiOutfits)

/** lookType id → slug label (for display) */
export const LOOKTYPE_ID_TO_SLUG: Record<number, string> = (() => {
  const m: Record<number, string> = {}
  for (const r of OUTFIT_ROWS) {
    const slug = outfitNameToSlug(r.name)
    m[r.male] = slug
    m[r.female] = slug
  }
  return m
})()

/** outfit name slug → canonical look type id (smaller id per outfit, usually male) */
export const SLUG_TO_CANONICAL_LOOKTYPE_ID: Record<string, number> = (() => {
  const inv: Record<string, number> = {}
  for (const r of OUTFIT_ROWS) {
    const slug = outfitNameToSlug(r.name)
    for (const id of [r.male, r.female]) {
      if (inv[slug] === undefined || id < inv[slug]) inv[slug] = id
    }
  }
  return inv
})()

export type AddonLevel = 0 | 1 | 2 | 3

export type OutfitGender = 'male' | 'female'

/**
 * Tibia outfit palette indices (0–132) per slot: head, primary (torso/body),
 * secondary (legs), detail (feet).
 */
export type TibiaOutfitColors = {
  head: number
  primary: number
  secondary: number
  detail: number
}

export const TIBIA_OUTFIT_COLOR_MAX = 132

export const DEFAULT_TIBIA_OUTFIT_COLORS: TibiaOutfitColors = {
  head: 95,
  primary: 113,
  secondary: 39,
  detail: 115,
}

export function clampOutfitColorIndex(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_TIBIA_OUTFIT_COLORS.head
  return Math.max(0, Math.min(TIBIA_OUTFIT_COLOR_MAX, Math.round(n)))
}

export function tibiaOutfitColorsFromApiArray(
  arr: number[] | null | undefined,
): TibiaOutfitColors {
  if (!Array.isArray(arr) || arr.length !== 4) {
    return { ...DEFAULT_TIBIA_OUTFIT_COLORS }
  }
  return {
    head: clampOutfitColorIndex(arr[0]!),
    primary: clampOutfitColorIndex(arr[1]!),
    secondary: clampOutfitColorIndex(arr[2]!),
    detail: clampOutfitColorIndex(arr[3]!),
  }
}

export function tibiaOutfitColorsToApiArray(
  c: TibiaOutfitColors,
): [number, number, number, number] {
  return [
    clampOutfitColorIndex(c.head),
    clampOutfitColorIndex(c.primary),
    clampOutfitColorIndex(c.secondary),
    clampOutfitColorIndex(c.detail),
  ]
}

/** OTClient `Outfit::getColor` — HSI palette (19×7 = 133 indices). */
export const TIBIA_HSI_H_STEPS = 19
export const TIBIA_HSI_SI_VALUES = 7
export const TIBIA_OUTFIT_PALETTE_SIZE = TIBIA_HSI_H_STEPS * TIBIA_HSI_SI_VALUES

/**
 * Map Tibia palette index → sRGB (matches Tibia client / OTClient `Outfit::getColor`).
 */
export function tibiaPaletteIndexToRgb(color: number): { r: number; g: number; b: number } {
  let c = color
  if (c < 0 || c >= TIBIA_OUTFIT_PALETTE_SIZE) c = 0

  let loc1 = 0
  let loc2 = 0
  let loc3 = 0

  if (c % TIBIA_HSI_H_STEPS !== 0) {
    loc1 = (c % TIBIA_HSI_H_STEPS) * (1 / 18)
    loc2 = 1
    loc3 = 1
    switch (Math.floor(c / TIBIA_HSI_H_STEPS)) {
      case 0:
        loc2 = 0.25
        loc3 = 1
        break
      case 1:
        loc2 = 0.25
        loc3 = 0.75
        break
      case 2:
        loc2 = 0.5
        loc3 = 0.75
        break
      case 3:
        loc2 = 0.667
        loc3 = 0.75
        break
      case 4:
        loc2 = 1
        loc3 = 1
        break
      case 5:
        loc2 = 1
        loc3 = 0.75
        break
      case 6:
        loc2 = 1
        loc3 = 0.5
        break
      default:
        break
    }
  } else {
    loc1 = 0
    loc2 = 0
    loc3 = 1 - c / TIBIA_HSI_H_STEPS / TIBIA_HSI_SI_VALUES
  }

  if (loc3 === 0) return { r: 0, g: 0, b: 0 }
  if (loc2 === 0) {
    const v = Math.floor(loc3 * 255)
    return { r: v, g: v, b: v }
  }

  let red = 0
  let green = 0
  let blue = 0

  if (loc1 < 1 / 6) {
    red = loc3
    blue = loc3 * (1 - loc2)
    green = blue + (loc3 - blue) * 6 * loc1
  } else if (loc1 < 2 / 6) {
    green = loc3
    blue = loc3 * (1 - loc2)
    red = green - (loc3 - blue) * (6 * loc1 - 1)
  } else if (loc1 < 3 / 6) {
    green = loc3
    red = loc3 * (1 - loc2)
    blue = red + (loc3 - red) * (6 * loc1 - 2)
  } else if (loc1 < 4 / 6) {
    blue = loc3
    red = loc3 * (1 - loc2)
    green = blue - (loc3 - red) * (6 * loc1 - 3)
  } else if (loc1 < 5 / 6) {
    blue = loc3
    green = loc3 * (1 - loc2)
    red = green + (loc3 - green) * (6 * loc1 - 4)
  } else {
    red = loc3
    green = loc3 * (1 - loc2)
    blue = red - (loc3 - green) * (6 * loc1 - 5)
  }

  return {
    r: Math.floor(red * 255),
    g: Math.floor(green * 255),
    b: Math.floor(blue * 255),
  }
}

/** CSS `rgb(...)` for palette swatches (sprite GIF is still untinted). */
export function tibiaOutfitPaletteCss(colorIndex: number): string {
  const { r, g, b } = tibiaPaletteIndexToRgb(clampOutfitColorIndex(colorIndex))
  return `rgb(${r}, ${g}, ${b})`
}

/** Map blob order (detail → head → legs → torso) to UI / API order. */
export function tibiaOutfitColorsFromBlobFields(
  detail: number,
  head: number,
  legs: number,
  torso: number,
): TibiaOutfitColors {
  return {
    head: clampOutfitColorIndex(head),
    primary: clampOutfitColorIndex(torso),
    secondary: clampOutfitColorIndex(legs),
    detail: clampOutfitColorIndex(detail),
  }
}

export type TibiaKeyedNumber = { key: string; value: number }
export type TibiaKeyedString = { key: string; value: string }
export type TibiaKeyedBool = { key: string; value: boolean }

export type TibiaOutfitPasteFraming = {
  ignoredBeforeMount: number
  mountSectionLabel: string
  ignoredBeforeMountColors: number
  mountColorsSectionLabel: string
  ignoredBeforeMountMountBody: number
}

export type TibiaOutfitPasteMount = {
  framing: TibiaOutfitPasteFraming
  /** Mount appearance colours (keys as in client, e.g. detail/head/legs/torso). */
  colors: TibiaKeyedNumber[]
  colorsRecord: Record<string, number>
  mountId: TibiaKeyedNumber
  mountName: TibiaKeyedString
}

export type TibiaOutfitPasteOutfit = {
  outfitSectionLabel: string
  ignoredBeforeOutfitColors: number
  outfitColorsSectionLabel: string
  ignoredBeforeOutfitBody: number
  /** Outfit layer colours in client order: detail, head, legs, torso. */
  colors: TibiaKeyedNumber[]
  colorsRecord: Record<string, number>
  firstAddOn: TibiaKeyedBool
  lookTypeId: TibiaKeyedNumber
  secondAddOn: TibiaKeyedBool
}

/** Trailing summon block on full client “Copy (all)” blobs. */
export type TibiaOutfitPasteSummon = {
  summonSectionLabel: string
  ignoredBeforeSummonBody: number
  summonId: TibiaKeyedNumber
}

/**
 * Full structured decode of Tibia “Copy (all)” (base64). Nested fields mirror the
 * client blob; use {@link TibiaOutfitPasteResult.colorsForApp} for UI storage.
 */
export type TibiaOutfitPasteResult = {
  mount: TibiaOutfitPasteMount
  outfit: TibiaOutfitPasteOutfit
  /** Present when the blob includes the trailing summon section (full client copy). */
  summon: TibiaOutfitPasteSummon | null
  /** lookType id + addon flags */
  lookTypeId: number
  addons: AddonLevel
  /**
   * head, primary (body/torso), secondary (legs), detail (feet) — Tibia palette indices.
   */
  colorsForApp: TibiaOutfitColors
}

export function getLookTypeIdForOutfit(
  outfitIndex: number,
  gender: OutfitGender,
): number | null {
  const row = OUTFIT_ROWS[outfitIndex]
  if (!row) return null
  return row[gender]
}

/**
 * Map stored look type string (from API / bazaar) to picker state.
 */
export function inferOutfitSelection(lookTypeStr: string | null | undefined): {
  outfitIndex: number
  gender: OutfitGender
} | null {
  const t = lookTypeStr?.trim()
  if (!t) return null
  if (!/^\d+$/.test(t)) return null
  const id = +t
  if (id <= 0) return null
  for (let i = 0; i < OUTFIT_ROWS.length; i++) {
    const r = OUTFIT_ROWS[i]
    if (r.male === id) return { outfitIndex: i, gender: 'male' }
    if (r.female === id) return { outfitIndex: i, gender: 'female' }
  }
  return null
}

/** Derive addon slot (0–3) from Tibia client “Copy (all)” first/second addon flags. */
export function addonsFromTibiaAddonBools(
  firstAddOn: boolean,
  secondAddOn: boolean,
): AddonLevel {
  if (firstAddOn && secondAddOn) return 3
  if (firstAddOn && !secondAddOn) return 1
  if (!firstAddOn && secondAddOn) return 2
  return 0
}

export function addonBoolsFromAddonLevel(addons: AddonLevel): {
  first: boolean
  second: boolean
} {
  return {
    first: addons === 1 || addons === 3,
    second: addons === 2 || addons === 3,
  }
}

/** Inverse of {@link tibiaOutfitColorsFromBlobFields} for encoding client blobs. */
export function tibiaOutfitColorsToBlobFields(c: TibiaOutfitColors): {
  detail: number
  head: number
  legs: number
  torso: number
} {
  return {
    detail: clampOutfitColorIndex(c.detail),
    head: clampOutfitColorIndex(c.head),
    legs: clampOutfitColorIndex(c.secondary),
    torso: clampOutfitColorIndex(c.primary),
  }
}

class TibiaBlobWriter {
  private readonly bytes: number[] = []

  byte(n: number): void {
    this.bytes.push(n & 255)
  }

  bool(v: boolean): void {
    this.bytes.push(v ? 245 : 244)
  }

  str(s: string): void {
    this.bytes.push(s.length + 96)
    for (let i = 0; i < s.length; i++) this.bytes.push(s.charCodeAt(i) & 255)
  }

  num(n: number): void {
    if (!Number.isFinite(n) || n < 0) throw new Error('invalid number')
    if (n < 24) this.bytes.push(n)
    else if (n <= 255) {
      this.bytes.push(24)
      this.bytes.push(n)
    } else {
      this.bytes.push(25)
      this.bytes.push((n >> 8) & 255)
      this.bytes.push(n & 255)
    }
  }

  keyedNum(key: string, value: number): void {
    this.str(key)
    this.num(value)
  }

  keyedStr(key: string, value: string): void {
    this.str(key)
    this.str(value)
  }

  toUint8Array(): Uint8Array {
    return new Uint8Array(this.bytes)
  }
}

function uint8ArrayToBase64(data: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < data.length; i++) bin += String.fromCharCode(data[i]!)
  // Tibia client strings usually omit base64 padding
  return btoa(bin).replace(/=+$/, '')
}

/** Tibia “Copy (colours)” — colours only, same keys/order as the client. */
export function encodeTibiaOutfitCopyColours(colors: TibiaOutfitColors): string {
  const { detail, head, legs, torso } = tibiaOutfitColorsToBlobFields(colors)
  const w = new TibiaBlobWriter()
  w.byte(0xa4)
  w.keyedNum('detail', detail)
  w.keyedNum('head', head)
  w.keyedNum('legs', legs)
  w.keyedNum('torso', torso)
  return uint8ArrayToBase64(w.toUint8Array())
}

export type TibiaEncodeCopyAllMount = {
  colors: { detail: number; head: number; legs: number; torso: number }
  id: number
  name: string
}

/** No mount — matches Tibia client when nothing is selected. */
export const TIBIA_DEFAULT_ENCODE_COPY_ALL_MOUNT: TibiaEncodeCopyAllMount = {
  colors: { detail: 0, head: 0, legs: 0, torso: 0 },
  id: 0,
  name: '',
}

/**
 * Build the mount block for {@link encodeTibiaOutfitCopyAll} from a stored Tibia mount id
 * (same as wiki `mount_id`). Mount dye slots default to 0 until we persist mount colours.
 */
export function tibiaMountSectionForCopyAll(opts: {
  mountId: string | null | undefined
  /** TibiaWiki / catalog display name; omit when unknown. */
  mountDisplayName?: string | null
}): TibiaEncodeCopyAllMount {
  const idStr = opts.mountId?.trim()
  if (!idStr || !/^\d+$/.test(idStr)) {
    return { ...TIBIA_DEFAULT_ENCODE_COPY_ALL_MOUNT }
  }
  return {
    id: Number.parseInt(idStr, 10),
    name: (opts.mountDisplayName ?? '').trim(),
    colors: { detail: 0, head: 0, legs: 0, torso: 0 },
  }
}

/** Summon block at end of “Copy (all)” — client includes this even when summon id is 0. */
export type TibiaEncodeCopyAllSummon = {
  id: number
}

const DEFAULT_ENCODE_SUMMON: TibiaEncodeCopyAllSummon = { id: 0 }

/**
 * Tibia “Copy (all)” — full blob for pasting in-game. Pass a real mount via
 * {@link tibiaMountSectionForCopyAll} when the profile mount should round-trip with the client.
 * Includes the trailing summon section so the client accepts paste (same layout as in-game).
 */
export function encodeTibiaOutfitCopyAll(
  lookTypeId: number,
  firstAddOn: boolean,
  secondAddOn: boolean,
  outfitColors: TibiaOutfitColors,
  mount: TibiaEncodeCopyAllMount = TIBIA_DEFAULT_ENCODE_COPY_ALL_MOUNT,
  summon: TibiaEncodeCopyAllSummon = DEFAULT_ENCODE_SUMMON,
): string {
  const oc = tibiaOutfitColorsToBlobFields(outfitColors)
  const mc = mount.colors

  const w = new TibiaBlobWriter()
  w.byte(0xa4)
  w.str('mount')
  w.byte(0xa2)
  w.str('color')
  w.byte(0xa4)

  w.keyedNum('detail', mc.detail)
  w.keyedNum('head', mc.head)
  w.keyedNum('legs', mc.legs)
  w.keyedNum('torso', mc.torso)
  w.keyedNum('id', mount.id)
  w.keyedStr('name', mount.name)

  w.str('outfit')
  w.byte(0xa4)
  w.str('color')
  w.byte(0xa4)

  w.keyedNum('detail', oc.detail)
  w.keyedNum('head', oc.head)
  w.keyedNum('legs', oc.legs)
  w.keyedNum('torso', oc.torso)

  w.str('firstAddOn')
  w.bool(firstAddOn)
  w.str('id')
  w.num(lookTypeId)
  w.str('secondAddOn')
  w.bool(secondAddOn)

  w.str('summon')
  w.byte(0xa1)
  w.keyedNum('id', summon.id)

  return uint8ArrayToBase64(w.toUint8Array())
}

function base64ToUint8Array(b64: string): Uint8Array | null {
  const normalized = b64
    .trim()
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const padLen = (4 - (normalized.length % 4)) % 4
  const padded = normalized + '='.repeat(padLen)
  try {
    const bin = atob(padded)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

function createTibiaBlobReaders(rawBytes: Uint8Array) {
  let pos = 0
  const getByte = (): number => {
    if (pos >= rawBytes.length) throw new Error('eof')
    return rawBytes[pos++]!
  }
  const getBool = (): boolean => {
    const b = getByte()
    if (b === 244) return false
    if (b === 245) return true
    throw new Error('bool')
  }
  const getNumber = (): number => {
    const b = getByte()
    if (b < 24) return b
    if (b === 24) return getByte()
    if (b === 25) return getByte() * 256 + getByte()
    throw new Error('num')
  }
  const getString = (): string => {
    const lenByte = getByte()
    const stringLength = lenByte - 96
    if (stringLength === 0) return ''
    if (stringLength < 0) throw new Error('str')
    const end = pos + stringLength
    if (end > rawBytes.length) throw new Error('str eof')
    let s = ''
    for (let i = pos; i < end; i++) s += String.fromCharCode(rawBytes[i]!)
    pos = end
    return s
  }
  const readKeyedNumber = (): TibiaKeyedNumber => ({
    key: getString(),
    value: getNumber(),
  })
  const readKeyedString = (): TibiaKeyedString => ({
    key: getString(),
    value: getString(),
  })
  const hasMoreBytes = (): boolean => pos < rawBytes.length
  return {
    getByte,
    getBool,
    getNumber,
    getString,
    readKeyedNumber,
    readKeyedString,
    hasMoreBytes,
  }
}

function keyedNumbersToRecord(pairs: TibiaKeyedNumber[]): Record<string, number> {
  const o: Record<string, number> = {}
  for (const p of pairs) o[p.key] = p.value
  return o
}

/**
 * Decode Tibia client “Copy (all)” outfit blob (base64).
 * Format matches the community OutfitCodeReader (OTLand): string length = byte − 96, etc.
 * Returns a nested structure suitable for `JSON.stringify` (no functions / cycles).
 */
export function parseTibiaOutfitPasteCode(raw: string): TibiaOutfitPasteResult | null {
  const rawBytes = base64ToUint8Array(raw)
  if (!rawBytes?.length) return null
  const {
    getByte,
    getBool,
    getString,
    readKeyedNumber,
    readKeyedString,
    hasMoreBytes,
  } = createTibiaBlobReaders(rawBytes)

  try {
    const framing: TibiaOutfitPasteFraming = {
      ignoredBeforeMount: getByte(),
      mountSectionLabel: getString(),
      ignoredBeforeMountColors: getByte(),
      mountColorsSectionLabel: getString(),
      ignoredBeforeMountMountBody: getByte(),
    }

    const mountColors: TibiaKeyedNumber[] = [
      readKeyedNumber(),
      readKeyedNumber(),
      readKeyedNumber(),
      readKeyedNumber(),
    ]
    const mountId = readKeyedNumber()
    const mountName = readKeyedString()

    const mount: TibiaOutfitPasteMount = {
      framing,
      colors: mountColors,
      colorsRecord: keyedNumbersToRecord(mountColors),
      mountId,
      mountName,
    }

    const outfitSectionLabel = getString()
    const ignoredBeforeOutfitColors = getByte()
    const outfitColorsSectionLabel = getString()
    const ignoredBeforeOutfitBody = getByte()

    const outfitColors: TibiaKeyedNumber[] = [
      readKeyedNumber(),
      readKeyedNumber(),
      readKeyedNumber(),
      readKeyedNumber(),
    ]
    const firstAddOn: TibiaKeyedBool = {
      key: getString(),
      value: getBool(),
    }
    const lookTypeIdPair = readKeyedNumber()
    const secondAddOn: TibiaKeyedBool = {
      key: getString(),
      value: getBool(),
    }

    const outfit: TibiaOutfitPasteOutfit = {
      outfitSectionLabel,
      ignoredBeforeOutfitColors,
      outfitColorsSectionLabel,
      ignoredBeforeOutfitBody,
      colors: outfitColors,
      colorsRecord: keyedNumbersToRecord(outfitColors),
      firstAddOn,
      lookTypeId: lookTypeIdPair,
      secondAddOn,
    }

    const lookTypeId = lookTypeIdPair.value
    const addons = addonsFromTibiaAddonBools(firstAddOn.value, secondAddOn.value)

    const [ocDetail, ocHead, ocLegs, ocTorso] = outfitColors
    const colorsForApp = tibiaOutfitColorsFromBlobFields(
      ocDetail.value,
      ocHead.value,
      ocLegs.value,
      ocTorso.value,
    )

    if (lookTypeId <= 0) return null

    let summon: TibiaOutfitPasteSummon | null = null
    if (hasMoreBytes()) {
      try {
        const summonSectionLabel = getString()
        const ignoredBeforeSummonBody = getByte()
        const summonId = readKeyedNumber()
        summon = {
          summonSectionLabel,
          ignoredBeforeSummonBody,
          summonId,
        }
      } catch {
        summon = null
      }
    }

    return {
      mount,
      outfit,
      summon,
      lookTypeId,
      addons,
      colorsForApp,
    }
  } catch {
    return null
  }
}

export type TibiaOutfitColoursOnlyPasteResult = {
  framing: { ignoredLeading: number }
  colors: TibiaKeyedNumber[]
  colorsRecord: Record<string, number>
  colorsForApp: TibiaOutfitColors
}

/**
 * Decode Tibia “Copy (colours)” only blob (shorter base64).
 */
export function parseTibiaColoursOnlyPasteCode(
  raw: string,
): TibiaOutfitColoursOnlyPasteResult | null {
  const rawBytes = base64ToUint8Array(raw)
  if (!rawBytes?.length) return null
  const { getByte, readKeyedNumber } = createTibiaBlobReaders(rawBytes)

  try {
    const framing = { ignoredLeading: getByte() }
    const colors: TibiaKeyedNumber[] = [
      readKeyedNumber(),
      readKeyedNumber(),
      readKeyedNumber(),
      readKeyedNumber(),
    ]
    const colorsRecord = keyedNumbersToRecord(colors)
    const detail = colors[0]!.value
    const head = colors[1]!.value
    const legs = colors[2]!.value
    const torso = colors[3]!.value
    const colorsForApp = tibiaOutfitColorsFromBlobFields(detail, head, legs, torso)
    return {
      framing,
      colors,
      colorsRecord,
      colorsForApp,
    }
  } catch {
    return null
  }
}

export function normalizeAddonLevel(n: unknown): AddonLevel {
  return n === 0 || n === 1 || n === 2 || n === 3 ? n : 3
}

/**
 * Resolved look type, addon tier, and colours for rendering a character outfit preview.
 */
export function resolveCharacterOutfitPreview(outfit: {
  id?: string | null
  addons?: unknown
  colors?: number[] | null
} | null | undefined): {
  lookTypeId: number
  addons: AddonLevel
  colors: TibiaOutfitColors
} | null {
  const addons = normalizeAddonLevel(outfit?.addons)
  const look = String(outfit?.id ?? '').trim()
  const lookTypeId = resolveLookTypeIdForPreview(look)
  if (lookTypeId == null) return null
  return {
    lookTypeId,
    addons,
    colors: tibiaOutfitColorsFromApiArray(outfit?.colors),
  }
}

/**
 * Numeric outfit image URL (Tibia uses look type code + addon index).
 * e.g. citizen with both addons → .../128_3.gif
 */
export function outfitImageUrl(lookTypeId: number, addons: AddonLevel): string {
  return `https://static.tibia.com/images/charactertrade/outfits/${lookTypeId}_${addons}.gif`
}

/** Bazaar “featured items” row: object id from Tibia (`/objects/{id}.gif`). */
export function characterTradeObjectGifUrl(objectId: number | string): string {
  const n = typeof objectId === 'string' ? Number(objectId) : objectId
  const id = Number.isFinite(n) ? Math.trunc(n) : 0
  return `https://static.tibia.com/images/charactertrade/objects/${id}.gif`
}

/** Bazaar mount list: client `mount_id` as used on Tibia.com character trade (`/mounts/{id}.gif`). */
export function characterTradeMountGifUrl(mountId: string): string {
  const id = mountId.trim()
  return `https://static.tibia.com/images/charactertrade/mounts/${id}.gif`
}

/** Addon index from bazaar outfit list (`0`–`3`); clamps invalid values. */
export function bazaarOutfitAddonLevel(type: number): AddonLevel {
  const t = Math.trunc(type)
  if (t <= 0) return 0
  if (t >= 3) return 3
  return t as AddonLevel
}

/**
 * Resolve input to a look type id for fetching: plain digits use as-is; names map via dictionary.
 */
export function resolveLookTypeIdForPreview(input: string): number | null {
  const t = input.trim()
  if (!t) return null
  if (/^\d+$/.test(t)) {
    const id = +t
    return id > 0 ? id : null
  }
  const slug = outfitNameToSlug(t)
  return SLUG_TO_CANONICAL_LOOKTYPE_ID[slug] ?? null
}

export function displayOutfitLabel(lookTypeId: number | null, fallbackInput: string): string {
  if (lookTypeId != null) {
    const slug = LOOKTYPE_ID_TO_SLUG[lookTypeId]
    if (slug) {
      const pretty = slug.replace(/_/g, ' ')
      return `${pretty} (${lookTypeId})`
    }
    return `look type ${lookTypeId}`
  }
  const t = fallbackInput.trim()
  if (!t) return '—'
  return outfitNameToSlug(t).replace(/_/g, ' ')
}

const ADDON_LABELS: Record<AddonLevel, string> = {
  0: 'No addons',
  1: 'Addon 1',
  2: 'Addon 2',
  3: 'Addon 1 & 2',
}

export function formatOutfitSelection(
  outfitIndex: number,
  gender: OutfitGender,
  addons: AddonLevel,
): string {
  const row = OUTFIT_ROWS[outfitIndex]
  const name = row?.name ?? 'Outfit'
  const g = gender === 'male' ? 'Male' : 'Female'
  return `${name} · ${g} · ${ADDON_LABELS[addons]}`
}

export function formatOutfitColorsLine(c: TibiaOutfitColors): string {
  return `Head ${c.head} · Primary ${c.primary} · Secondary ${c.secondary} · Detail ${c.detail}`
}
