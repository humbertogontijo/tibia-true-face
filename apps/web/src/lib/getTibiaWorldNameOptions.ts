import {
  collectWorldNamesFromWorldsResponse,
} from '@tibiagram/tibia-data'
import tibiaDataWorlds from '@tibiagram/tibia-data/generated/v1/worlds'

/** World names from generated `packages/tibia-data/generated/v1/worlds.ts`. */
export function getTibiaWorldNameOptions(): string[] {
  return collectWorldNamesFromWorldsResponse(tibiaDataWorlds)
}
