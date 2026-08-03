import type { Metadata } from 'next'
import localFont from 'next/font/local'
import { Press_Start_2P } from 'next/font/google'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages, getTranslations, setRequestLocale } from 'next-intl/server'
import { BossCheckSessionProvider } from '@/app/bosses/boss-check-session'
import { DomainRarityPopulationProvider } from '@/components/domain-rarity-population-provider'
import { TibiaWikiCatalogProvider } from '@/components/tibia-wiki-catalog-provider'
import { Nav } from '@/components/nav'
import { ThemeProvider } from '@/components/theme-provider'
import { emptyDailyBoosts, getDailyBoosts } from '@/lib/server/boosts-cached'
import './globals.css'

const tibiaSans = localFont({
  src: '../assets/fonts/tibia.ttf',
  variable: '--font-sans',
  display: 'swap',
  weight: '400',
  adjustFontFallback: 'Arial',
  fallback: ['ui-monospace', 'Consolas', 'monospace'],
})

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations({ locale, namespace: 'metadata' })
  return {
    title: {
      default: t('title'),
      template: t('titleTemplate'),
    },
    description: t('description'),
  }
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const locale = await getLocale()
  setRequestLocale(locale)
  const [messages, boosts] = await Promise.all([
    getMessages(),
    getDailyBoosts().catch(() => emptyDailyBoosts()),
  ])

  return (
    <html lang={locale} suppressHydrationWarning>
      <body
        className={`${tibiaSans.variable} min-h-screen font-sans`}
      >
        <NextIntlClientProvider messages={messages}>
          <ThemeProvider>
            <DomainRarityPopulationProvider>
            <TibiaWikiCatalogProvider>
            <BossCheckSessionProvider>
            <Nav boosts={boosts} />
            <main
              id="main-content"
              tabIndex={-1}
              className="app-page-bg app-vignette relative min-h-[calc(100vh-6.5rem)] pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <div className="app-page-inner mx-auto w-full max-w-screen-2xl">
                {children}
              </div>
            </main>
            </BossCheckSessionProvider>
            </TibiaWikiCatalogProvider>
            </DomainRarityPopulationProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
