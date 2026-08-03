import { describe, expect, test } from 'bun:test'
import { decryptSecret, encryptSecret } from './secretBox'

describe('secretBox', () => {
  test('round-trips plaintext', async () => {
    const key = 'test-key-material-please-change'
    const packed = await encryptSecret('super-secret-bearer', key)
    expect(packed.startsWith('v1.')).toBe(true)
    const plain = await decryptSecret(packed, key)
    expect(plain).toBe('super-secret-bearer')
  })

  test('different iv each time', async () => {
    const key = 'test-key'
    const a = await encryptSecret('x', key)
    const b = await encryptSecret('x', key)
    expect(a).not.toBe(b)
  })
})
