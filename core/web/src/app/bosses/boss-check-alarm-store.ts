const FIRED_ALARMS_KEY = 'tibiaTrueFace:bosses:checkFiredAlarms'
const FIRED_TTL_MS = 48 * 60 * 60 * 1000

export type BossCheckAlarmEvent = {
  id: string
  bossId: string
  bossName: string
  atMs: number
}

export function bossCheckAlarmId(bossId: string, atMs: number): string {
  return `${bossId}:${atMs}`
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
}

export function loadFiredBossCheckAlarms(nowMs: number = Date.now()): Set<string> {
  const record = loadFiredRecord()
  const cutoff = nowMs - FIRED_TTL_MS
  const active: Record<string, number> = {}
  const ids = new Set<string>()

  for (const [id, firedAt] of Object.entries(record)) {
    if (firedAt >= cutoff) {
      active[id] = firedAt
      ids.add(id)
    }
  }

  if (Object.keys(active).length !== Object.keys(record).length) {
    saveFiredRecord(active)
  }

  return ids
}

export function isBossCheckAlarmFired(id: string, nowMs: number = Date.now()): boolean {
  return loadFiredBossCheckAlarms(nowMs).has(id)
}

export function markBossCheckAlarmFired(id: string, nowMs: number = Date.now()) {
  const record = loadFiredRecord()
  record[id] = nowMs
  saveFiredRecord(record)
}
