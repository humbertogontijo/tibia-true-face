import {
  createDb,
  getDatabaseUrl,
  importRarityCatalogFromBazaarData,
  rebuildRarityCatalog,
} from '../src/index'

const url = getDatabaseUrl()
const db = createDb(url)

console.error('[db] rarity_catalog rebuild: starting')
const started = Date.now()

try {
  const source = (process.env.BAZAAR_RARITY_SOURCE ?? 'bazaar-data').trim().toLowerCase()
  if (source !== 'local') {
    const result = await importRarityCatalogFromBazaarData(db)
    console.error(
      `[db] rarity_catalog import from bazaar-data: population=${result.populationN} rows=${result.rows} (${Date.now() - started}ms)`,
    )
  } else {
    await rebuildRarityCatalog(db)
    console.error(`[db] rarity_catalog local rebuild: complete (${Date.now() - started}ms)`)
  }
} catch (err) {
  console.error('[db] rarity_catalog rebuild: failed')
  console.error(err)
  process.exit(1)
}
