import { createDb, rebuildRarityCatalog } from '../src/index'

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('DATABASE_URL is required')
    process.exit(1)
  }
  const db = createDb(url)
  console.error('refresh-compendium-population: rebuilding compendium_population_stats …')
  const start = Date.now()
  await rebuildRarityCatalog(db)
  console.error(`done in ${((Date.now() - start) / 1000).toFixed(1)}s`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
