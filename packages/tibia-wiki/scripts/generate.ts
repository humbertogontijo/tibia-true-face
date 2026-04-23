#!/usr/bin/env bun
import { generateTibiaWikiDataFiles } from '../src/generateTibiaWikiDataFiles'
import { tibiaWikiSplitJsonDir } from '../src/paths'

generateTibiaWikiDataFiles({ outputDir: tibiaWikiSplitJsonDir() }).catch((e) => {
  console.error(e)
  process.exit(1)
})
