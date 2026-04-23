import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Split TibiaWiki modules (`achievements.ts`, `bestiary.ts`, `items.ts`, etc.) produced by
 * `bun run --cwd packages/tibia-wiki generate`.
 *
 * **Note:** In Next.js SSR this resolves relative to the compiled chunk (`.next/…`), not the
 * package on disk — use {@link tibiaWikiSplitJsonDirsToTry} for loading in the web app.
 */
export function tibiaWikiSplitJsonDir(): string {
  return join(PKG_ROOT, 'generated', 'v1')
}

/**
 * Candidate dirs for `packages/tibia-wiki/generated/v1` from `process.cwd()` (monorepo root vs `apps/web`).
 * De-duplicated; safe for Next.js server bundles where {@link tibiaWikiSplitJsonDir} is wrong.
 */
export function tibiaWikiSplitJsonDirsToTry(): string[] {
  const cwd = process.cwd()
  const fromRepoRoot = join(cwd, 'packages', 'tibia-wiki', 'generated', 'v1')
  const fromWebApp = join(cwd, '..', 'packages', 'tibia-wiki', 'generated', 'v1')
  const fromImportMeta = tibiaWikiSplitJsonDir()
  const seen = new Set<string>()
  const out: string[] = []
  for (const p of [fromRepoRoot, fromWebApp, fromImportMeta]) {
    if (!seen.has(p)) {
      seen.add(p)
      out.push(p)
    }
  }
  return out
}

/**
 * Default output directory for wiki JSON when running `generate` from the repo root or `apps/web`.
 */
export function tibiaWikiGeneratedV1DefaultDir(): string {
  const cwd = process.cwd()
  if (existsSync(join(cwd, 'packages', 'tibia-wiki', 'package.json'))) {
    return join(cwd, 'packages', 'tibia-wiki', 'generated', 'v1')
  }
  return join(cwd, '..', 'packages', 'tibia-wiki', 'generated', 'v1')
}
