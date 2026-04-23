import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Directory containing `worlds.ts` from `bun run --cwd packages/tibia-data generate`. */
export function tibiaDataGeneratedV1Dir(): string {
  return join(PKG_ROOT, 'generated', 'v1')
}
