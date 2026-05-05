/**
 * Plain-line migration runner for CI / Railway: avoids drizzle-kit's Hanji spinner
 * (\\r + line erase), which log sinks often collapse or hide next to the real error.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import postgres from 'postgres'
import { getDatabaseUrl } from '../src/databaseConfig'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const migrationsFolder = path.resolve(scriptDir, '../drizzle')

const url = getDatabaseUrl()
const sql = postgres(url, { max: 1 })
try {
  const journal = readMigrationFiles({ migrationsFolder })
  console.error(
    `[db] drizzle migrate: ${journal.length} migration(s) in journal; applying from ${migrationsFolder}`,
  )
  await migrate(drizzle(sql), { migrationsFolder })
  console.error('[db] drizzle migrate: complete')
} catch (err) {
  console.error('[db] drizzle migrate: failed')
  console.error(err)
  process.exit(1)
} finally {
  await sql.end({ timeout: 5 })
}
