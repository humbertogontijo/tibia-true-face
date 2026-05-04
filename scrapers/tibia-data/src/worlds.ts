import { fetchTibiaDataJson, type FetchTibiaDataJsonOptions } from './client'

/** Single world row from `/v4/worlds` (`regular_worlds` / `tournament_worlds`). */
export type TibiaDataWorldListEntry = {
  name: string
  status: string
  players_online: number
  location: string
  pvp_type: string
  premium_only: boolean
  transfer_type: string
  battleye_protected: boolean
  battleye_date: string
  game_world_type: string
  tournament_world_type: string
}

export type TibiaDataInformation = {
  api: { version: number; release: string; commit: string }
  timestamp: string
  tibia_urls: string[]
  status: { http_code: number }
}

/** Payload under the `worlds` key of `GET /v4/worlds`. */
export type TibiaDataWorldsPayload = {
  players_online: number
  record_players: number
  record_date: string
  regular_worlds: TibiaDataWorldListEntry[]
  /** May be `null` when there are no tournament worlds. */
  tournament_worlds: TibiaDataWorldListEntry[] | null
}

/** Full JSON body of `GET https://api.tibiadata.com/v4/worlds`. */
export type TibiaDataWorldsResponse = {
  worlds: TibiaDataWorldsPayload
  information: TibiaDataInformation
}

export async function fetchWorldsFromTibiaData(
  options?: FetchTibiaDataJsonOptions,
): Promise<TibiaDataWorldsResponse> {
  return fetchTibiaDataJson<TibiaDataWorldsResponse>('/worlds', options)
}

/** Unique world names from generated `worlds.ts` / `GET /v4/worlds`, sorted A–Z. */
export function collectWorldNamesFromWorldsResponse(data: {
  readonly worlds: {
    readonly regular_worlds: ReadonlyArray<{ readonly name: string }>
    readonly tournament_worlds: ReadonlyArray<{ readonly name: string }> | null
  }
}): string[] {
  const w = data.worlds
  const names = [
    ...w.regular_worlds.map((x) => x.name),
    ...(w.tournament_worlds ?? []).map((x) => x.name),
  ]
  return [...new Set(names)].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  )
}
