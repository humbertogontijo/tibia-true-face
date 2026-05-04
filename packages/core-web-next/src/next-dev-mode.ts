/**
 * Whether Next should run in dev (`next dev`) or production (`next start` / prepared build).
 *
 * Prefer `TTF_NEXT_DEV=1` or `TTF_NEXT_DEV=0` in app scripts (explicit).
 * Falls back to `npm_lifecycle_event` and `NODE_ENV` so `bun run src/...` still works.
 */
export function resolveNextDevMode(): boolean {
  const v = process.env.TTF_NEXT_DEV
  if (v === '1' || v === 'true') return true
  if (v === '0' || v === 'false') return false

  const lifecycle = process.env.npm_lifecycle_event
  if (lifecycle === 'start') return false
  if (lifecycle === 'dev') return true

  return process.env.NODE_ENV !== 'production'
}
