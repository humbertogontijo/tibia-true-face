'use server'

import {
  parseTibiaAchievementPaste,
  type ParsedAchievementPaste,
} from '@tibia-true-face/shared'
import { getPublicWikiCatalog } from '@tibia-true-face/tibia-wiki'

/**
 * Same parser as the Tibia True Face API (Cheerio + heuristics), runs only on the Next server.
 */
export async function previewAchievementPaste(
  raw: string,
): Promise<ParsedAchievementPaste | null> {
  try {
    return parseTibiaAchievementPaste(raw, getPublicWikiCatalog())
  } catch {
    return null
  }
}
