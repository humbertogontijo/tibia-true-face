/**
 * Downloads Tibia client dat/spr archive and unpacks `.dat` / `.spr` into `clientCacheDir`.
 */
import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join } from 'node:path'

/** Default ots.me layout: `{version}.zip` (e.g. 1501 → Tibia 15.01). */
export function defaultTibiaClientZipUrl(clientVersion: number): string {
  return `https://downloads.ots.me/data/tibia-clients/dat_and_spr/${clientVersion}.zip`
}

function zipFileNameFromUrl(zipUrl: string): string {
  const path = new URL(zipUrl).pathname
  const name = basename(path)
  if (!name || name === '/' || !name.endsWith('.zip')) {
    throw new Error(`Cannot derive zip file name from URL: ${zipUrl}`)
  }
  return name
}

export type DownloadTibiaClientConfig = {
  /**
   * Cache directory: zip is stored here, unzip staging is a subfolder, `.dat`/`.spr` are moved here.
   * Safe to delete after outfit GIFs are generated.
   */
  clientCacheDir: string
  /**
   * Client build id used in the default zip URL (see {@link defaultTibiaClientZipUrl}).
   * Ignored when `zipUrl` is set.
   */
  clientVersion: number
  /**
   * Full URL of the `.zip` archive. Defaults to {@link defaultTibiaClientZipUrl}`(clientVersion)`.
   */
  zipUrl?: string
}

async function downloadZip(zipPath: string, zipUrl: string): Promise<void> {
  mkdirSync(dirname(zipPath), { recursive: true })
  process.stdout.write(`Downloading ${zipUrl} …\n`)
  const res = await fetch(zipUrl)
  if (!res.ok) throw new Error(`GET ${zipUrl} -> ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  writeFileSync(zipPath, buf)
  process.stdout.write(`Saved ${zipPath}\n`)
}

function unzipToStaging(zipPath: string, staging: string): void {
  rmSync(staging, { recursive: true, force: true })
  mkdirSync(staging, { recursive: true })
  process.stdout.write(`Unzipping to ${staging} …\n`)
  try {
    execFileSync('unzip', ['-o', zipPath, '-d', staging], { stdio: 'inherit' })
  } catch (e) {
    throw new Error(
      '`unzip` failed. Install unzip (e.g. apt install unzip) or unzip manually: ' + zipPath,
      { cause: e },
    )
  }
}

function moveDatSprToClient(staging: string, clientDir: string): void {
  mkdirSync(clientDir, { recursive: true })

  function walk(dir: string): void {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name)
      if (e.isDirectory()) {
        walk(p)
      } else if (e.isFile()) {
        const lower = e.name.toLowerCase()
        if (lower.endsWith('.dat') || lower.endsWith('.spr')) {
          const dest = join(clientDir, e.name)
          renameSync(p, dest)
          process.stdout.write(`→ ${dest}\n`)
        }
      }
    }
  }

  walk(staging)
  rmSync(staging, { recursive: true, force: true })
}

function removeZip(zipPath: string): void {
  try {
    unlinkSync(zipPath)
    process.stdout.write(`Removed ${zipPath}\n`)
  } catch {
    // keep zip if removal fails
  }
}

/** Download and extract Tibia `.dat` + `.spr` into `clientCacheDir`. Requires `unzip` on PATH. */
export async function downloadTibiaClientDatSpr(config: DownloadTibiaClientConfig): Promise<void> {
  const { clientCacheDir, clientVersion } = config
  const zipUrl = config.zipUrl ?? defaultTibiaClientZipUrl(clientVersion)
  const zipName = zipFileNameFromUrl(zipUrl)
  const zipPath = join(clientCacheDir, zipName)
  const staging = join(clientCacheDir, `.unpack-${clientVersion}`)

  mkdirSync(clientCacheDir, { recursive: true })
  await downloadZip(zipPath, zipUrl)
  unzipToStaging(zipPath, staging)
  moveDatSprToClient(staging, clientCacheDir)
  removeZip(zipPath)
  console.log('Done:', clientCacheDir)
}
