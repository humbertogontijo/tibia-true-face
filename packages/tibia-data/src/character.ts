import { TIBIADATA_V4_BASE } from './constants'

export type TibiaDataCharacter = {
  name: string
  level?: number
  world?: string
  vocation?: string
  sex?: string
  comment?: string
  achievement_points?: number
}

/** Maps to `character_tibia_data` columns (Tibia Data API v4 only). */
export type TibiaDataCharacterSnapshotFields = {
  informationTimestamp: Date
  name: string | null
  title: string | null
  unlockedTitles: number | null
  sex: string | null
  vocation: string | null
  level: number | null
  world: string | null
  residence: string | null
  achievementPoints: number | null
  lastLogin: Date | null
  accountStatus: string | null
  comment: string | null
  guildName: string | null
  guildRank: string | null
  accountCreated: Date | null
  loyaltyTitle: string | null
  achievements: { name: string; grade: number; secret: boolean }[] | null
  otherCharacters: {
    name: string
    world: string
    status: string
    deleted: boolean
    main: boolean
    traded: boolean
  }[] | null
}

export type FetchTibiaDataCharacterResult = {
  informationTimestamp: Date
  snapshot: TibiaDataCharacterSnapshotFields
  /** Slim shape for callers that only need core fields + comment. */
  character: TibiaDataCharacter
}

function parseIsoDate(s: unknown): Date | null {
  if (typeof s !== 'string' || !s.trim()) return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

function numOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function strOrNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null
}

/**
 * Parse Tibia Data v4 `/v4/character/:name` JSON into DB-oriented fields.
 * Returns `null` if `character.character` is missing or not an object.
 */
export function parseTibiaDataCharacterResponse(
  data: unknown,
  fallbackName: string,
): FetchTibiaDataCharacterResult | null {
  if (!data || typeof data !== 'object') return null
  const root = data as Record<string, unknown>
  const info = root.information
  let informationTimestamp = new Date()
  if (info && typeof info === 'object') {
    const ts = (info as Record<string, unknown>).timestamp
    if (typeof ts === 'string') {
      const parsed = parseIsoDate(ts)
      if (parsed) informationTimestamp = parsed
    }
  }

  const wrap = root.character
  if (!wrap || typeof wrap !== 'object') return null
  const inner = (wrap as Record<string, unknown>).character
  if (!inner || typeof inner !== 'object') return null
  const c = inner as Record<string, unknown>

  const guild = c.guild
  let guildName: string | null = null
  let guildRank: string | null = null
  if (guild && typeof guild === 'object') {
    const g = guild as Record<string, unknown>
    guildName = strOrNull(g.name)
    guildRank = strOrNull(g.rank)
  }

  let accountCreated: Date | null = null
  let loyaltyTitle: string | null = null
  const acc = root.account_information
  if (acc && typeof acc === 'object') {
    const a = acc as Record<string, unknown>
    accountCreated = parseIsoDate(a.created)
    loyaltyTitle = strOrNull(a.loyalty_title)
  }

  let achievements: TibiaDataCharacterSnapshotFields['achievements'] = null
  if (Array.isArray(root.achievements)) {
    const achOut: NonNullable<TibiaDataCharacterSnapshotFields['achievements']> = []
    for (const e of root.achievements) {
      if (!e || typeof e !== 'object') continue
      const o = e as Record<string, unknown>
      const achName = strOrNull(o.name)
      if (!achName) continue
      const grade = numOrNull(o.grade) ?? 0
      const secret = o.secret === true
      achOut.push({ name: achName, grade, secret })
    }
    achievements = achOut.length ? achOut : null
  }

  let otherCharacters: TibiaDataCharacterSnapshotFields['otherCharacters'] = null
  if (Array.isArray(root.other_characters)) {
    const ocOut: NonNullable<TibiaDataCharacterSnapshotFields['otherCharacters']> = []
    for (const e of root.other_characters) {
      if (!e || typeof e !== 'object') continue
      const o = e as Record<string, unknown>
      const ocName = strOrNull(o.name)
      const ocWorld = strOrNull(o.world)
      if (!ocName || !ocWorld) continue
      ocOut.push({
        name: ocName,
        world: ocWorld,
        status: strOrNull(o.status) ?? '',
        deleted: o.deleted === true,
        main: o.main === true,
        traded: o.traded === true,
      })
    }
    otherCharacters = ocOut.length ? ocOut : null
  }

  const name = strOrNull(c.name) ?? fallbackName
  const level = numOrNull(c.level)
  const snapshot: TibiaDataCharacterSnapshotFields = {
    informationTimestamp,
    name,
    title: strOrNull(c.title),
    unlockedTitles: numOrNull(c.unlocked_titles),
    sex: strOrNull(c.sex),
    vocation: strOrNull(c.vocation),
    level,
    world: strOrNull(c.world),
    residence: strOrNull(c.residence),
    achievementPoints: numOrNull(c.achievement_points),
    lastLogin: parseIsoDate(c.last_login),
    accountStatus: strOrNull(c.account_status),
    comment: strOrNull(c.comment),
    guildName,
    guildRank,
    accountCreated,
    loyaltyTitle,
    achievements,
    otherCharacters,
  }

  const character: TibiaDataCharacter = {
    name,
    ...(level != null ? { level } : {}),
    ...(snapshot.world ? { world: snapshot.world } : {}),
    ...(snapshot.vocation ? { vocation: snapshot.vocation } : {}),
    ...(snapshot.sex ? { sex: snapshot.sex } : {}),
    ...(snapshot.comment ? { comment: snapshot.comment } : {}),
    ...(snapshot.achievementPoints != null
      ? { achievement_points: snapshot.achievementPoints }
      : {}),
  }

  return { informationTimestamp, snapshot, character }
}

export async function fetchCharacterFromTibiaData(
  name: string,
): Promise<TibiaDataCharacter | null> {
  const full = await fetchTibiaDataCharacter(name)
  return full?.character ?? null
}

/** Successful HTTP response with parseable `character.character`. */
export async function fetchTibiaDataCharacter(
  name: string,
): Promise<FetchTibiaDataCharacterResult | null> {
  const encoded = encodeURIComponent(name)
  const res = await fetch(`${TIBIADATA_V4_BASE}/character/${encoded}`, {
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) return null
  let data: unknown
  try {
    data = await res.json()
  } catch {
    return null
  }
  return parseTibiaDataCharacterResponse(data, name)
}
