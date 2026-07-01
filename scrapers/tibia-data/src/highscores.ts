import { fetchTibiaDataJson, type FetchTibiaDataJsonOptions } from './client'
import type { TibiaDataInformation } from './worlds'

/** Single row from `highscore_list` on `GET /v4/highscores/:world/:category/:vocation/:page`. */
export type TibiaDataHighscoreEntry = {
  rank: number
  name: string
  vocation: string
  world: string
  level: number
  value: number
}

export type TibiaDataHighscorePageMeta = {
  current_page: number
  total_pages: number
  total_records: number
}

export type TibiaDataHighscoresPayload = {
  world: string
  category: string
  vocation: string
  highscore_age: number
  highscore_list: TibiaDataHighscoreEntry[]
  highscore_page: TibiaDataHighscorePageMeta
}

/** Full JSON body of `GET https://api.tibiadata.com/v4/highscores/:world/:category/:vocation/:page`. */
export type TibiaDataHighscoresResponse = {
  highscores: TibiaDataHighscoresPayload
  information: TibiaDataInformation
}

export async function fetchHighscoresFromTibiaData(
  world: string,
  category: 'experience',
  vocation: 'all',
  page: number,
  options?: FetchTibiaDataJsonOptions,
): Promise<TibiaDataHighscoresResponse> {
  const encodedWorld = encodeURIComponent(world)
  const path = `/highscores/${encodedWorld}/${category}/${vocation}/${page}`
  return fetchTibiaDataJson<TibiaDataHighscoresResponse>(path, options)
}
