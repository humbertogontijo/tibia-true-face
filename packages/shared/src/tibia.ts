import { z } from 'zod'

/** Tibia character names: letters, spaces, apostrophe; normalize for comparison. */
export function normalizeCharacterName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

const nameSchema = z
  .string()
  .min(1)
  .max(29)
  .regex(/^[\w\s']+$/, 'Invalid character name')

export function parseCharacterName(name: string): string {
  const n = normalizeCharacterName(name)
  nameSchema.parse(n)
  return n
}
