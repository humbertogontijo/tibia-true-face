/**
 * AES-256-GCM secret box for at-rest tokens (Observer bearer, etc.).
 * Key material: env string hashed to 32 bytes via SHA-256 (any length secret).
 */

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64')
  }
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary)
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'))
  }
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

/** Copy into a fresh ArrayBuffer-backed view for WebCrypto BufferSource typing. */
function asAesBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy
}

async function deriveKey(keyMaterial: string): Promise<CryptoKey> {
  const enc = new TextEncoder()
  const hash = await crypto.subtle.digest('SHA-256', enc.encode(keyMaterial))
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ])
}

/** Format: `v1.<ivB64>.<cipherB64>` */
export async function encryptSecret(
  plaintext: string,
  keyMaterial: string,
): Promise<string> {
  const key = await deriveKey(keyMaterial)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext),
  )
  return `v1.${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(cipher))}`
}

export async function decryptSecret(
  packed: string,
  keyMaterial: string,
): Promise<string> {
  const parts = packed.split('.')
  if (parts.length !== 3 || parts[0] !== 'v1') {
    throw new Error('[secretBox] invalid ciphertext format')
  }
  const iv = asAesBytes(base64ToBytes(parts[1]!))
  const data = asAesBytes(base64ToBytes(parts[2]!))
  const key = await deriveKey(keyMaterial)
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)
  return new TextDecoder().decode(plain)
}

export function requireSecretKey(envValue: string | undefined | null, name: string): string {
  const v = envValue?.trim() ?? ''
  if (!v) {
    throw new Error(`${name} must be set to encrypt/decrypt secrets`)
  }
  return v
}
