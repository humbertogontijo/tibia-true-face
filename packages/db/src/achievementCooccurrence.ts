import { sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { compendiumOwner } from './schema'
import * as schema from './schema'

export type Db = PostgresJsDatabase<typeof schema>

/** Minimum share of Character A's achievements a profile must share to enter the cohort. */
export const ACHIEVEMENT_COHORT_MIN_OVERLAP_RATIO = 0.85

function sqlWhereSlugIn(column: ReturnType<typeof sql>, slugs: string[]) {
  return sql`${column} IN (${sql.join(
    slugs.map((s) => sql`${s}`),
    sql`, `,
  )})`
}

function firstIntFromExecute(res: unknown, key: string): number {
  let row: Record<string, unknown> | undefined
  if (Array.isArray(res)) {
    row = res[0] as Record<string, unknown> | undefined
  } else if (res && typeof res === 'object' && 'rows' in res) {
    row = (res as { rows: Record<string, unknown>[] }).rows[0]
  } else if (res && typeof res === 'object' && Symbol.iterator in Object(res)) {
    row = [...(res as Iterable<Record<string, unknown>>)][0]
  }
  return Number(row?.[key] ?? 0)
}

function slugPctRowsFromExecute(res: unknown): { slug: string; pct: number }[] {
  let list: unknown[] = []
  if (Array.isArray(res)) {
    list = res
  } else if (res && typeof res === 'object' && 'rows' in res) {
    list = (res as { rows: unknown[] }).rows
  } else if (res && typeof res === 'object' && Symbol.iterator in Object(res)) {
    list = [...(res as Iterable<unknown>)]
  }
  const out: { slug: string; pct: number }[] = []
  for (const row of list) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const slug = String(r.slug ?? '')
    const rawPct = r.pct
    const pct = typeof rawPct === 'number' ? rawPct : Number(rawPct ?? 0)
    if (slug && Number.isFinite(pct)) out.push({ slug, pct })
  }
  return out
}

/** How many of Character A's achievements a profile must share to count as "similar progress". */
export function achievementCohortMinOverlap(subjectCount: number): number {
  if (subjectCount <= 0) return 0
  if (subjectCount <= 3) return subjectCount
  const byRatio = Math.ceil(subjectCount * ACHIEVEMENT_COHORT_MIN_OVERLAP_RATIO)
  const slack = Math.max(5, Math.ceil(subjectCount * 0.08))
  const byMargin = subjectCount - slack
  return Math.min(subjectCount, Math.max(10, Math.min(byRatio, byMargin)))
}

/** Holders for a slug subset only — avoids scanning the full compendium (~900k rows). */
function achievementHoldersCte(slugs: string[], cteName = 'achievement_holders') {
  if (slugs.length === 0) {
    return sql`${sql.raw(cteName)} AS (
      SELECT NULL::text AS slug, NULL::text AS cid WHERE false
    )`
  }
  return sql`${sql.raw(cteName)} AS (
      SELECT ca.achievement_id AS slug, ca.owner_id AS cid
      FROM compendium_achievements ca
      WHERE ca.owner_kind = ${compendiumOwner.character}::compendium_owner_kind
        AND ${sqlWhereSlugIn(sql`ca.achievement_id`, slugs)}
      UNION ALL
      SELECT ca.achievement_id AS slug, c.id AS cid
      FROM compendium_achievements ca
      INNER JOIN auction a ON a.id = ca.owner_id
      INNER JOIN characters c ON c.name = a.character_name
      WHERE ca.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
        AND ${sqlWhereSlugIn(sql`ca.achievement_id`, slugs)}
    )`
}

function cohortSelectSql(subject: string[], minOverlap: number, holdersCte: string) {
  if (subject.length === 0) {
    return sql`SELECT id AS cid FROM characters`
  }
  return sql`
    SELECT ah.cid
    FROM ${sql.raw(holdersCte)} ah
    GROUP BY ah.cid
    HAVING COUNT(DISTINCT ah.slug) >= ${minOverlap}
  `
}

export type AchievementCooccurrenceResult = {
  /** Profiles in the overlap cohort (similar progress to Character A). */
  cohortSize: number
  /** Required shared achievements with Character A to enter the cohort. */
  cohortMinOverlap: number
  /** Percent of the cohort that also holds each candidate slug (0–100). */
  bySlug: Map<string, number>
}

/**
 * Among profiles that share at least {@link achievementCohortMinOverlap} of Character A's
 * achievements, what % also hold each candidate slug? When A has none, cohort = all characters.
 */
export async function getAchievementCooccurrencePcts(
  db: Db,
  subjectSlugs: readonly string[],
  candidateSlugs: readonly string[],
): Promise<AchievementCooccurrenceResult> {
  if (candidateSlugs.length === 0) {
    return { cohortSize: 0, cohortMinOverlap: 0, bySlug: new Map() }
  }

  const subject = [...new Set(subjectSlugs.filter(Boolean))]
  const candidates = [...new Set(candidateSlugs.filter(Boolean))]
  const minOverlap = achievementCohortMinOverlap(subject.length)

  const [countRes, pctRes] = await Promise.all([
    db.execute(sql`
      WITH ${achievementHoldersCte(subject, 'subject_holders')},
      cohort AS (
        ${cohortSelectSql(subject, minOverlap, 'subject_holders')}
      )
      SELECT COUNT(*)::int AS n FROM cohort
    `),
    db.execute(sql`
      WITH ${achievementHoldersCte(subject, 'subject_holders')},
      cohort AS (
        ${cohortSelectSql(subject, minOverlap, 'subject_holders')}
      ),
      ${achievementHoldersCte(candidates, 'candidate_holders')},
      cohort_count AS (
        SELECT COUNT(*)::int AS n FROM cohort
      )
      SELECT
        ch.slug::text AS slug,
        (COUNT(DISTINCT ch.cid)::float * 100.0 / GREATEST((SELECT n FROM cohort_count), 1)) AS pct
      FROM candidate_holders ch
      INNER JOIN cohort co ON co.cid = ch.cid
      GROUP BY ch.slug
    `),
  ])

  const cohortSize = firstIntFromExecute(countRes, 'n')
  const bySlug = new Map<string, number>()
  for (const row of slugPctRowsFromExecute(pctRes)) {
    bySlug.set(row.slug, row.pct)
  }
  for (const slug of candidates) {
    if (!bySlug.has(slug)) bySlug.set(slug, 0)
  }

  return { cohortSize, cohortMinOverlap: minOverlap, bySlug }
}
