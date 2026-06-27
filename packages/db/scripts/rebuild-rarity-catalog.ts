import { createDb, getDatabaseUrl, rebuildRarityCatalog } from '../src/index'

const url = getDatabaseUrl()
const db = createDb(url)

console.error('[db] rarity_catalog rebuild: starting')
const started = Date.now()

try {
  await rebuildRarityCatalog(db)
  console.error(`[db] rarity_catalog rebuild: complete (${Date.now() - started}ms)`)
} catch (err) {
  console.error('[db] rarity_catalog rebuild: failed')
  console.error(err)
  process.exit(1)
}
