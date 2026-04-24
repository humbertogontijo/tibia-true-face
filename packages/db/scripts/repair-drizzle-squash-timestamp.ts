/**
 * After squashing migrations, `meta/_journal.json` may assign a new `when` to
 * `0001_schema.sql` that is newer than rows in `drizzle.__drizzle_migrations`.
 * Drizzle then replays 0001 and fails (e.g. "relation account already exists").
 *
 * Idempotent: if the DB already has schema from 0001 but the latest applied
 * `created_at` is still below 0001's journal `when`, insert a row for 0001
 * (hash + when) so only newer migrations run.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import postgres from 'postgres'
import { getDatabaseUrl } from '../src/databaseConfig'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const drizzleDir = path.join(scriptDir, '../drizzle')

type Journal = {
  entries: Array<{ idx: number; when: number; tag: string }>
}

const journal = JSON.parse(
  fs.readFileSync(path.join(drizzleDir, 'meta/_journal.json'), 'utf8'),
) as Journal

const entries = journal.entries.slice().sort((a, b) => a.idx - b.idx)
if (entries.length < 2) {
  process.exit(0)
}

const baselineEntry = entries[1]
const sqlPath = path.join(drizzleDir, `${baselineEntry.tag}.sql`)
const file = fs.readFileSync(sqlPath, 'utf8')
const hash = crypto.createHash('sha256').update(file).digest('hex')

const sql = postgres(getDatabaseUrl(), { max: 1 })
try {
  const [{ schema_ready: schemaReady }] = await sql`
    select exists (
      select 1
      from information_schema.tables
      where table_schema = 'public' and table_name = 'account'
    ) as schema_ready
  `
  if (!schemaReady) {
    process.exit(0)
  }

  const [{ journal_ready: journalReady }] = await sql`
    select to_regclass('drizzle.__drizzle_migrations') is not null as journal_ready
  `
  if (!journalReady) {
    process.exit(0)
  }

  const [{ count, max_at: maxAtRaw }] = await sql`
    select
      count(*)::int as count,
      coalesce(max(created_at), 0)::bigint as max_at
    from drizzle.__drizzle_migrations
  `
  const maxAt = Number(maxAtRaw)
  if (count === 0 || maxAt >= baselineEntry.when) {
    process.exit(0)
  }

  await sql`
    insert into drizzle.__drizzle_migrations ("hash", "created_at")
    values (${hash}, ${baselineEntry.when})
  `
  console.log(
    `[db] drizzle: recorded ${baselineEntry.tag} baseline (when=${baselineEntry.when}) so squashed migrations are not replayed`,
  )
} finally {
  await sql.end({ timeout: 5 })
}
