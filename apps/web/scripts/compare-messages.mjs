#!/usr/bin/env node
/**
 * Compare locale JSON files: reports keys present in one file but not the other
 * (symmetric diff). Use to catch missing translations after editing messages.
 *
 * Run from apps/web: `node scripts/compare-messages.mjs`
 */

import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const aPath = join(root, 'messages', 'en.json')
const bPath = join(root, 'messages', 'pt-br.json')

function flatten(obj, prefix = '') {
  /** @type {string[]} */
  const keys = []
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flatten(v, path))
    } else {
      keys.push(path)
    }
  }
  return keys
}

function loadJson(path) {
  if (!existsSync(path)) {
    console.error(`Missing file: ${path}`)
    process.exit(1)
  }
  return JSON.parse(readFileSync(path, 'utf8'))
}

const en = loadJson(aPath)
const pt = loadJson(bPath)
const enKeys = new Set(flatten(en).sort())
const ptKeys = new Set(flatten(pt).sort())

const onlyEn = [...enKeys].filter((k) => !ptKeys.has(k)).sort()
const onlyPt = [...ptKeys].filter((k) => !enKeys.has(k)).sort()

if (onlyEn.length === 0 && onlyPt.length === 0) {
  console.log('OK: en.json and pt-br.json have the same key set (' + enKeys.size + ' keys).')
  process.exit(0)
}

console.error('Mismatched message keys between en.json and pt-br.json\n')
if (onlyEn.length) {
  console.error('Only in en.json (missing in pt-br.json):')
  for (const k of onlyEn) console.error('  ' + k)
  console.error('')
}
if (onlyPt.length) {
  console.error('Only in pt-br.json (missing in en.json):')
  for (const k of onlyPt) console.error('  ' + k)
  console.error('')
}
process.exit(1)
