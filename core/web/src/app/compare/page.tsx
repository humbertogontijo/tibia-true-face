import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { compareCharactersPath } from '@/lib/routes'
import { CompareLoading } from './compare-loading'
import { ComparePageInner } from './compare-page-inner'

function legacyCompareRedirectQuery(
  sp: Record<string, string | string[] | undefined>,
): string {
  const rest = new URLSearchParams()
  for (const [k, v] of Object.entries(sp)) {
    if (k === 'a' || k === 'b') continue
    if (typeof v === 'string') {
      if (v) rest.set(k, v)
    } else if (Array.isArray(v)) {
      for (const item of v) {
        if (typeof item === 'string' && item) rest.append(k, item)
      }
    }
  }
  const tail = rest.toString()
  return tail ? `?${tail}` : ''
}

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const a = typeof sp.a === 'string' ? sp.a.trim() : ''
  const b = typeof sp.b === 'string' ? sp.b.trim() : ''
  const suffix = legacyCompareRedirectQuery(sp)

  if (a && b) redirect(`${compareCharactersPath(a, b)}${suffix}`)
  if (a) redirect(`${compareCharactersPath(a)}${suffix}`)

  return (
    <Suspense fallback={<CompareLoading />}>
      <ComparePageInner />
    </Suspense>
  )
}
