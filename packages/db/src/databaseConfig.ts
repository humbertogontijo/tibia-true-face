/**
 * Default Postgres URL for local dev (matches `docker-compose.dev.yml` / `.env.example`).
 * Use `DATABASE_URL` in the environment to override.
 */
export const DEFAULT_DATABASE_URL =
  'postgresql://tibia_tf:tibia_tf@localhost:5432/tibia_tf' as const

export function getDatabaseUrl(): string {
  return process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL
}
