import { describe, expect, test } from 'bun:test'
import { resolveServerBoot } from './server-boot'

const manual = { hour: 10, minute: 0, second: 0 }
const override = { hour: 10, minute: 7, second: 0 }

describe('resolveServerBoot', () => {
  test('uses manual boot when no world is selected', () => {
    expect(
      resolveServerBoot({
        world: null,
        bootDetectedAt: null,
        manualBoot: manual,
        override: null,
      }),
    ).toMatchObject({
      bootTime: manual,
      usesManual: true,
      isOverride: false,
    })
  })

  test('uses manual boot when world has no detected boot', () => {
    expect(
      resolveServerBoot({
        world: 'Antica',
        bootDetectedAt: null,
        manualBoot: manual,
        override: null,
      }),
    ).toMatchObject({
      bootTime: manual,
      usesManual: true,
      isOverride: false,
    })
  })

  test('uses detected boot when present', () => {
    const iso = '2026-08-01T13:05:12.000Z'
    const resolved = resolveServerBoot({
      world: 'Antica',
      bootDetectedAt: iso,
      manualBoot: manual,
      override: null,
    })
    expect(resolved.usesManual).toBe(false)
    expect(resolved.isOverride).toBe(false)
    expect(resolved.detectedBoot).not.toBeNull()
    expect(resolved.bootTime).toEqual(resolved.detectedBoot)
  })

  test('prefers override while it is supplied', () => {
    const iso = '2026-08-01T13:05:12.000Z'
    expect(
      resolveServerBoot({
        world: 'Antica',
        bootDetectedAt: iso,
        manualBoot: manual,
        override,
      }),
    ).toMatchObject({
      bootTime: override,
      isOverride: true,
      usesManual: false,
    })
  })

  test('ignores override when caller cleared it after boot refresh', () => {
    const iso = '2026-08-02T13:06:00.000Z'
    const resolved = resolveServerBoot({
      world: 'Antica',
      bootDetectedAt: iso,
      manualBoot: manual,
      override: null,
    })
    expect(resolved.isOverride).toBe(false)
    expect(resolved.bootTime).toEqual(resolved.detectedBoot)
    expect(resolved.bootTime).not.toEqual(override)
  })
})
