import {
  collectWorldNamesFromWorldsResponse,
} from '@tibia-true-face/tibia-data'
import tibiaDataWorlds from '@tibia-true-face/tibia-data/generated/v1/worlds'

/** World names from generated `scrapers/tibia-data/generated/v1/worlds.ts`. */
export function getTibiaWorldNameOptions(): string[] {
  return collectWorldNamesFromWorldsResponse(tibiaDataWorlds)
}
