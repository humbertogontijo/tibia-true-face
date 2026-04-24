import { hasLocale } from 'next-intl'
import { NextRequest, NextResponse } from 'next/server'
import { routing } from './i18n/routing'

/** Must match next-intl / `RequestLocale.js` (middleware sets this for unprefixed routes). */
const HEADER_LOCALE = 'X-NEXT-INTL-LOCALE'

const locales = routing.locales
const defaultLocale = routing.defaultLocale
const cookieName: string =
  typeof routing.localeCookie === 'object' && routing.localeCookie !== null
    ? (routing.localeCookie.name ?? 'NEXT_LOCALE')
    : 'NEXT_LOCALE'

function localeFromAcceptLanguage(header: string | null): string | undefined {
  if (!header) return undefined
  const first = header.split(',')[0]?.trim().split(';')[0]?.toLowerCase()
  if (!first) return undefined
  if (first === 'pt-br' || first === 'pt_br' || first.startsWith('pt')) {
    return 'pt-br'
  }
  if (first.startsWith('en')) {
    return 'en'
  }
  return undefined
}

function resolveLocale(request: NextRequest): string {
  const fromCookie = request.cookies.get(cookieName)?.value
  if (fromCookie && hasLocale(locales, fromCookie)) {
    return fromCookie
  }
  const fromAl = localeFromAcceptLanguage(request.headers.get('accept-language'))
  if (fromAl && hasLocale(locales, fromAl)) {
    return fromAl
  }
  return defaultLocale
}

function applyLocaleCookie(request: NextRequest, response: NextResponse, locale: string) {
  if (routing.localeCookie === false) return
  const has = request.cookies.has(cookieName)
  const current = request.cookies.get(cookieName)?.value
  if (!has || current !== locale) {
    response.cookies.set(cookieName, locale, {
      path: '/',
      sameSite: 'lax',
      ...(typeof routing.localeCookie === 'object' && routing.localeCookie !== null
        ? routing.localeCookie
        : {}),
    })
  }
}

export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  const prefixMatch = pathname.match(/^\/(en|pt-br)(?=\/|$)/)
  if (prefixMatch) {
    const locale = prefixMatch[1] as 'en' | 'pt-br'
    const pathWithoutLocalePrefix = pathname.slice(prefixMatch[0].length) || '/'
    const url = request.nextUrl.clone()
    url.pathname = pathWithoutLocalePrefix
    const response = NextResponse.redirect(url)
    applyLocaleCookie(request, response, locale)
    return response
  }

  const locale = resolveLocale(request)
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set(HEADER_LOCALE, locale)

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  })
  applyLocaleCookie(request, response, locale)
  return response
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
}
