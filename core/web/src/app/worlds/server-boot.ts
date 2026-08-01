import {
  formatServerBootTime,
  parseServerBootTime,
  type ServerBootTime,
} from '@tibia-true-face/shared'

export const DEFAULT_SERVER_BOOT: ServerBootTime = {
  hour: 10,
  minute: 0,
  second: 0,
}

const MANUAL_BOOT_KEY = 'tibiaTrueFace:bosses:serverBootTime'
const WORLD_OVERRIDES_KEY = 'tibiaTrueFace:worlds:bootOverrides'

type WorldBootOverride = {
  basedOnBootDetectedAt: string
  time: string
}

type WorldBootOverrides = Record<string, WorldBootOverride>

export function serverBootTimeFromDetectedAt(iso: string): ServerBootTime | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const hour = read('hour') % 24
  const minute = read('minute')
  const second = read('second')
  if (
    !Number.isFinite(hour) ||
    !Number.isFinite(minute) ||
    !Number.isFinite(second)
  ) {
    return null
  }
  return { hour, minute, second }
}

export function loadManualServerBoot(): ServerBootTime {
  if (typeof window === 'undefined') return DEFAULT_SERVER_BOOT
  try {
    const raw = localStorage.getItem(MANUAL_BOOT_KEY)
    if (!raw) return DEFAULT_SERVER_BOOT
    return parseServerBootTime(raw) ?? DEFAULT_SERVER_BOOT
  } catch {
    return DEFAULT_SERVER_BOOT
  }
}

export function saveManualServerBoot(time: ServerBootTime) {
  localStorage.setItem(MANUAL_BOOT_KEY, formatServerBootTime(time))
}

function worldKey(world: string): string {
  return world.trim().toLowerCase()
}

function loadOverrides(): WorldBootOverrides {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(WORLD_OVERRIDES_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as WorldBootOverrides
  } catch {
    return {}
  }
}

function saveOverrides(overrides: WorldBootOverrides) {
  localStorage.setItem(WORLD_OVERRIDES_KEY, JSON.stringify(overrides))
}

/** Override is kept only while it matches the current observed bootDetectedAt. */
export function loadWorldBootOverride(
  world: string,
  bootDetectedAt: string,
): ServerBootTime | null {
  const entry = loadOverrides()[worldKey(world)]
  if (!entry) return null
  if (entry.basedOnBootDetectedAt !== bootDetectedAt) {
    clearWorldBootOverride(world)
    return null
  }
  return parseServerBootTime(entry.time)
}

export function saveWorldBootOverride(
  world: string,
  bootDetectedAt: string,
  time: ServerBootTime,
) {
  const overrides = loadOverrides()
  overrides[worldKey(world)] = {
    basedOnBootDetectedAt: bootDetectedAt,
    time: formatServerBootTime(time),
  }
  saveOverrides(overrides)
}

export function clearWorldBootOverride(world: string) {
  const overrides = loadOverrides()
  const key = worldKey(world)
  if (!(key in overrides)) return
  delete overrides[key]
  saveOverrides(overrides)
}

export type ResolvedServerBoot = {
  bootTime: ServerBootTime
  detectedBoot: ServerBootTime | null
  bootDetectedAt: string | null
  isOverride: boolean
  /** True when the player must (or can) set time without an observed boot. */
  usesManual: boolean
}

export function resolveServerBoot(options: {
  world: string | null
  bootDetectedAt: string | null
  manualBoot: ServerBootTime
  /** Override already validated against bootDetectedAt, or null. */
  override: ServerBootTime | null
}): ResolvedServerBoot {
  const { world, bootDetectedAt, manualBoot, override } = options
  if (!world || !bootDetectedAt) {
    return {
      bootTime: manualBoot,
      detectedBoot: null,
      bootDetectedAt: null,
      isOverride: false,
      usesManual: true,
    }
  }
  const detectedBoot = serverBootTimeFromDetectedAt(bootDetectedAt)
  if (!detectedBoot) {
    return {
      bootTime: manualBoot,
      detectedBoot: null,
      bootDetectedAt,
      isOverride: false,
      usesManual: true,
    }
  }
  if (override) {
    return {
      bootTime: override,
      detectedBoot,
      bootDetectedAt,
      isOverride: true,
      usesManual: false,
    }
  }
  return {
    bootTime: detectedBoot,
    detectedBoot,
    bootDetectedAt,
    isOverride: false,
    usesManual: false,
  }
}
