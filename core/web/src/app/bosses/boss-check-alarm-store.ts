const FIRED_ALARMS_KEY = 'tibiaTrueFace:bosses:checkFiredAlarms'
const FIRED_TTL_MS = 48 * 60 * 60 * 1000
const BROADCAST_CHANNEL = 'tibiaTrueFace:bossCheckAlarms'

export type BossCheckAlarmEvent = {
  id: string
  bossId: string
  bossName: string
  atMs: number
}

export function bossCheckAlarmId(bossId: string, atMs: number): string {
  return `${bossId}:${atMs}`
}

let firedCache: { record: Record<string, number>; loadedAt: number } | null = null
let broadcast: BroadcastChannel | null = null

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null
  broadcast ??= new BroadcastChannel(BROADCAST_CHANNEL)
  return broadcast
}

function pruneRecord(record: Record<string, number>, nowMs: number): Record<string, number> {
  const cutoff = nowMs - FIRED_TTL_MS
  const active: Record<string, number> = {}
  for (const [id, firedAt] of Object.entries(record)) {
    if (firedAt >= cutoff) active[id] = firedAt
  }
  return active
}

function loadFiredRecord(): Record<string, number> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(FIRED_ALARMS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    const out: Record<string, number> = {}
    for (const [id, firedAt] of Object.entries(parsed)) {
      if (typeof id === 'string' && typeof firedAt === 'number') {
        out[id] = firedAt
      }
    }
    return out
  } catch {
    return {}
  }
}

function saveFiredRecord(record: Record<string, number>) {
  localStorage.setItem(FIRED_ALARMS_KEY, JSON.stringify(record))
  firedCache = { record, loadedAt: Date.now() }
  getBroadcastChannel()?.postMessage({ type: 'fired', record })
}

function ensureFiredCache(nowMs: number): Record<string, number> {
  if (firedCache && nowMs - firedCache.loadedAt < 500) {
    return firedCache.record
  }
  const pruned = pruneRecord(loadFiredRecord(), nowMs)
  firedCache = { record: pruned, loadedAt: nowMs }
  if (Object.keys(pruned).length !== Object.keys(loadFiredRecord()).length) {
    saveFiredRecord(pruned)
  }
  return pruned
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === FIRED_ALARMS_KEY) {
      firedCache = null
    }
  })
  getBroadcastChannel()?.addEventListener('message', (event) => {
    const data = event.data as { type?: string; record?: Record<string, number> }
    if (data?.type === 'fired' && data.record) {
      firedCache = { record: data.record, loadedAt: Date.now() }
    }
  })
}

export function loadFiredBossCheckAlarms(nowMs: number = Date.now()): Set<string> {
  const active = ensureFiredCache(nowMs)
  return new Set(Object.keys(active))
}

export function isBossCheckAlarmFired(id: string, nowMs: number = Date.now()): boolean {
  return ensureFiredCache(nowMs)[id] != null
}

export function markBossCheckAlarmFired(id: string, nowMs: number = Date.now()) {
  const record = { ...ensureFiredCache(nowMs), [id]: nowMs }
  const pruned = pruneRecord(record, nowMs)
  saveFiredRecord(pruned)
}
