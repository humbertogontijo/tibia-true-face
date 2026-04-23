/**
 * Default Postgres URL for local dev (matches `docker-compose.yml` / `.env.example`).
 * Use `DATABASE_URL` in the environment to override.
 */
export const DEFAULT_DATABASE_URL =
  'postgresql://tibiagram:tibiagram@localhost:5432/tibiagram' as const

export function getDatabaseUrl(): string {
  return process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL
}
