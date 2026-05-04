/** Client-side API base URL (browser); must stay `NEXT_PUBLIC_*`. */
export function getPublicApiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'
}
