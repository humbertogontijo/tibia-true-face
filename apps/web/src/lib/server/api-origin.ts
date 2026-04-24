import 'server-only'

/** Hono base URL for server-side fetches (RSC / route handlers). */
export function getServerApiOrigin(): string {
  return (
    process.env.INTERNAL_API_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    'http://127.0.0.1:3001'
  )
}
