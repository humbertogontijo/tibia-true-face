import { createRequire } from 'node:module'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import next from 'next'

/**
 * Next.js app directory (`core/web`), relative to this package in the monorepo.
 * Override with `CORE_WEB_DIR` (absolute or cwd-relative) for tests or non-standard layouts.
 */
export const coreWebDir: string = (() => {
  const override = process.env.CORE_WEB_DIR?.trim()
  if (override) {
    return path.isAbsolute(override) ? override : path.resolve(process.cwd(), override)
  }
  return path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../../core/web',
  )
})()

export type NextRequestHandler = (
  req: IncomingMessage,
  res: ServerResponse,
) => Promise<void>

/** Prepare Next from `core/web` and return its Node request handler (unchanged cwd). */
export async function prepareCoreWebNext(dev: boolean): Promise<NextRequestHandler> {
  const prev = process.cwd()
  process.chdir(coreWebDir)
  try {
    const app = next({ dev, dir: '.' })
    await app.prepare()
    return app.getRequestHandler()
  } finally {
    process.chdir(prev)
  }
}

/** Production build via Next’s CLI module (same as `next build`). */
export async function buildNextApp(): Promise<void> {
  const prev = process.cwd()
  process.chdir(coreWebDir)
  try {
    const require = createRequire(path.join(coreWebDir, 'package.json'))
    const { nextBuild } = require('next/dist/cli/next-build.js') as {
      nextBuild: (options: Record<string, unknown>, directory?: string) => Promise<void>
    }
    await nextBuild({}, coreWebDir)
  } finally {
    process.chdir(prev)
  }
}

/** Custom Node HTTP server wrapping `next()` (dev or production). */
export async function startNextApp(dev: boolean): Promise<void> {
  const port = Number(process.env.PORT ?? 3000)
  const handle = await prepareCoreWebNext(dev)
  createServer((req, res) => {
    void handle(req, res)
  }).listen(port, () => {
    console.log(`Next (${dev ? 'dev' : 'start'}) → http://localhost:${port}`)
  })
}
