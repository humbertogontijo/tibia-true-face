/** Prefix JSON routes served by the Hono API (mounted at `/api`). */
export function withApiPrefix(path: string): string {
  if (path.startsWith('/api')) return path
  return path.startsWith('/') ? `/api${path}` : `/api/${path}`
}
