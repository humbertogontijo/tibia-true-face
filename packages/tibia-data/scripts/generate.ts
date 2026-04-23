#!/usr/bin/env bun
import { generateWorldsJsonFile } from '../src/generateWorldsJsonFile'
import { tibiaDataGeneratedV1Dir } from '../src/paths'

generateWorldsJsonFile({ outputDir: tibiaDataGeneratedV1Dir() }).catch((e) => {
  console.error(e)
  process.exit(1)
})
