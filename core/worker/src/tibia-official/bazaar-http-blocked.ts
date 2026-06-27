import { logTibiaOfficialBazaarHttpBlocked } from '@tibia-true-face/tibia-official'
import { workerAppConfig } from '../emq/config'

const TIBIA_BAZAAR_BLOCKED_STATUS_RE = /\bbad status (403|429)\b/

export function isTibiaBazaarHttpBlockedError(err: unknown): err is Error {
  return err instanceof Error && TIBIA_BAZAAR_BLOCKED_STATUS_RE.test(err.message)
}

export function tibiaBazaarHttpBlockedCooldownMs(err: Error): number {
  const base = workerAppConfig.bazaar.worker.httpBlockedCooldownMs
  if (!err.message.includes('cloudflare_challenge')) {
    return base
  }
  return Math.max(base, workerAppConfig.bazaar.worker.cloudflareChallengeCooldownMs)
}

export function logTibiaBazaarHttpBlockedCooldown(cooldownMs: number): void {
  console.warn(
    `[tibia-true-face-worker] event=bazaar_http_blocked_cooldown ms=${String(cooldownMs)}`,
  )
}

/** Log 403/429 and return cooldown ms, or `null` when the error is unrelated. */
export function classifyTibiaBazaarHttpBlocked(err: unknown): number | null {
  if (!isTibiaBazaarHttpBlockedError(err)) return null
  logTibiaOfficialBazaarHttpBlocked(err)
  const cooldownMs = tibiaBazaarHttpBlockedCooldownMs(err)
  if (cooldownMs > 0) {
    logTibiaBazaarHttpBlockedCooldown(cooldownMs)
  }
  return cooldownMs
}
