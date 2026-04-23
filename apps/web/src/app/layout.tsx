import type { Metadata } from 'next'
import localFont from 'next/font/local'
import { Geist_Mono, Press_Start_2P } from 'next/font/google'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages, getTranslations, setRequestLocale } from 'next-intl/server'
import { DomainRarityPopulationProvider } from '@/components/domain-rarity-population-provider'
import { Nav } from '@/components/nav'
import { ThemeProvider } from '@/components/theme-provider'
import './globals.css'

const tibiaSans = localFont({
  src: '../assets/fonts/tibia.ttf',
  variable: '--font-sans',
  display: 'swap',
  fallback: ['ui-monospace', 'Consolas', 'monospace'],
})

const pressStart = Press_Start_2P({
  variable: '--font-display',
  subsets: ['latin'],
  weight: '400',
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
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
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#eceef2' },
    { media: '(prefers-color-scheme: dark)', color: '#0f1114' },
  ],
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const locale = await getLocale()
  setRequestLocale(locale)
  const messages = await getMessages()

  return (
    <html lang={locale} suppressHydrationWarning>
      <body
        className={`${tibiaSans.variable} ${pressStart.variable} ${geistMono.variable} min-h-screen font-sans antialiased`}
      >
        <NextIntlClientProvider messages={messages}>
          <ThemeProvider>
            <DomainRarityPopulationProvider>
            <Nav />
            <main
              id="main-content"
              tabIndex={-1}
              className="app-page-bg app-vignette relative min-h-[calc(100vh-6.5rem)] pb-[max(1.5rem,env(safe-area-inset-bottom))] outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <div className="app-page-inner mx-auto w-full max-w-screen-2xl">
                {children}
              </div>
            </main>
            </DomainRarityPopulationProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
