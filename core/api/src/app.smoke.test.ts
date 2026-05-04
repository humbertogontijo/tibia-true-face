import { describe, expect, test } from 'bun:test'
import { app } from './app'

describe('HTTP app', () => {
  test('GET /api/health', async () => {
    const res = await app.request('http://test/api/health')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
  })
})
