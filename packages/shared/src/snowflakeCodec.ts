/** 64-bit unsigned snowflake stored as 8 bytes big-endian, encoded as base64url (no padding). */

const U64_MAX = (1n << 64n) - 1n

function bigintToUint8BE8(n: bigint): Uint8Array {
  if (n < 0n || n > U64_MAX) throw new Error('snowflake_out_of_range')
  const buf = new Uint8Array(8)
  let x = n
  for (let i = 7; i >= 0; i--) {
    buf[i] = Number(x & 0xffn)
    x >>= 8n
  }
  return buf
}

function uint8BE8ToBigInt(buf: Uint8Array): bigint {
  if (buf.length !== 8) throw new Error('snowflake_invalid_length')
  let n = 0n
  for (let i = 0; i < 8; i++) n = (n << 8n) | BigInt(buf[i]!)
  return n
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  const b64 = btoa(bin)
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(s: string): Uint8Array {
  const t = s.trim()
  const pad = t.length % 4 === 0 ? '' : '='.repeat(4 - (t.length % 4))
  const b64 = t.replace(/-/g, '+').replace(/_/g, '/') + pad
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** Canonical form for APIs and URLs (base64url, unpadded). */
export function snowflakeBigIntToBase64Url(id: bigint): string {
  return bytesToBase64Url(bigintToUint8BE8(id))
}

export function snowflakeBase64UrlToBigInt(encoded: string): bigint {
  const bytes = base64UrlToBytes(encoded)
  return uint8BE8ToBigInt(bytes)
}

/**
 * Parse user/API input: decimal string (only digits) or base64url snowflake.
 * Use this for route params and forms — never Number() the decimal form (precision loss).
 */
export function parseSnowflakeInput(input: string): bigint {
  const t = input.trim()
  if (!t) throw new Error('invalid_snowflake')
  if (/^[0-9]+$/.test(t)) return BigInt(t)
  return snowflakeBase64UrlToBigInt(t)
}

/** Normalize any supported snowflake input to canonical base64url (for Drizzle snowflake columns). */
export function normalizeSnowflakeInput(input: string): string {
  return snowflakeBigIntToBase64Url(parseSnowflakeInput(input))
}
