import { describe, expect, test } from 'bun:test'

import { responseBodyIndicatesCloudflareJsChallenge } from './http'

describe('responseBodyIndicatesCloudflareJsChallenge', () => {
  test('detects cf-mitigated interstitial markers', () => {
    expect(
      responseBodyIndicatesCloudflareJsChallenge(
        `<!DOCTYPE html><html lang="en-US"><head><title>Just a moment...</title>`,
      ),
    ).toBe(true)
    expect(
      responseBodyIndicatesCloudflareJsChallenge(
        '<script src="/cdn-cgi/challenge-platform/foo.js"></script>',
      ),
    ).toBe(true)
    expect(
      responseBodyIndicatesCloudflareJsChallenge(
        'https://challenges.cloudflare.com/turnstile',
      ),
    ).toBe(true)
  })

  test('allows normal-ish HTML prefixes', () => {
    expect(
      responseBodyIndicatesCloudflareJsChallenge(
        `<!DOCTYPE html><html><head><title>Tibia Account Management</title>`,
      ),
    ).toBe(false)
  })
})
