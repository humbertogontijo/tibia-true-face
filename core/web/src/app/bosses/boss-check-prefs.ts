/** localStorage helpers for creature-checker sound selection. */

const SOUND_BY_BOSS_KEY = 'tibiaTrueFace:bosses:checkSoundByBoss'
const LEGACY_SOUND_KEY = 'tibiaTrueFace:bosses:checkSound'

const LEGACY_ALL_BOSS_IDS = [
  'mystic-jaguar',
  'hive',
  'mawhawk',
  'albino-dragon',
  'banelord',
] as const

export function loadSoundByBoss(): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = localStorage.getItem(SOUND_BY_BOSS_KEY)
    if (raw) {
      const arr = JSON.parse(raw) as unknown
      if (Array.isArray(arr)) {
        return new Set(arr.filter((x) => typeof x === 'string') as string[])
      }
    }
    if (localStorage.getItem(LEGACY_SOUND_KEY) === '1') {
      return new Set(LEGACY_ALL_BOSS_IDS)
    }
    return new Set()
  } catch {
    return new Set()
  }
}

export function saveSoundByBoss(ids: ReadonlySet<string>) {
  localStorage.setItem(SOUND_BY_BOSS_KEY, JSON.stringify([...ids]))
}
