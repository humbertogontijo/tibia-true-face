import type { Config } from 'tailwindcss'
import tailwindcssAnimate from 'tailwindcss-animate'
import plugin from 'tailwindcss/plugin'

const config: Config = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    /** Auction stat shells / urgency text classes live in lib (e.g. `auctionStatTone.ts`). */
    './src/lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      /**
       * Slightly larger than default Tailwind — bitmap Tibia font is hard to read at 0.75rem.
       * Every step is bumped so `text-xs` / `text-sm` / headings stay legible together.
       */
      fontSize: {
        xs: ['0.875rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        sm: ['1rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        base: ['1.125rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        lg: ['1.25rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        xl: ['1.375rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        '2xl': ['1.625rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        '3xl': ['2rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        '4xl': ['2.5rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        '5xl': ['3.25rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        '6xl': ['4rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        '7xl': ['4.75rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        '8xl': ['6.25rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
        '9xl': ['8.25rem', { lineHeight: '1', letterSpacing: '0.0625rem' }],
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-monospace', 'monospace'],
        mono: ['var(--font-geist-mono)', 'ui-monospace', 'monospace'],
        display: ['var(--font-display)', 'var(--font-sans)', 'monospace'],
        heading: ['var(--font-sans)', 'var(--font-display)', 'monospace'],
      },
      boxShadow: {
        pixel: '4px 4px 0 0 rgb(0 0 0 / 0.35)',
        'pixel-lg': '6px 6px 0 0 rgb(0 0 0 / 0.45)',
        'pixel-inset': 'inset 2px 2px 0 rgb(255 255 255 / 0.08)',
      },
      colors: {
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--primary-foreground)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-foreground)',
        },
        destructive: {
          DEFAULT: 'var(--destructive)',
          foreground: 'var(--destructive-foreground)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          foreground: 'var(--accent-foreground)',
        },
        popover: {
          DEFAULT: 'var(--popover)',
          foreground: 'var(--popover-foreground)',
        },
        card: {
          DEFAULT: 'var(--card)',
          foreground: 'var(--card-foreground)',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) + 2px)',
        sm: 'calc(var(--radius) - 0px)',
      },
    },
  },
  plugins: [
    tailwindcssAnimate,
    /**
     * Supplements `theme.fontSize` pixel-* entries with `font-family` and `word-spacing`
     * (not supported on fontSize tuples in Tailwind’s core plugin).
     * Use `!text-pixel-14` etc. when you need the old `!pixel-font-14` behavior.
     */
    plugin(({ addUtilities }) => {
      const filledPixel = {
        fontFamily: 'var(--font-filled)',
        wordSpacing: '-0.1875rem',
      } as const
      addUtilities({
        '.text-pixel-14': filledPixel,
        '.text-pixel-16': filledPixel,
        '.text-pixel-32': filledPixel,
        '.text-pixel-48': filledPixel,
      })
    }),
  ],
}

export default config
