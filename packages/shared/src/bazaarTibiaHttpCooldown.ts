/**
 * When Tibia (or its edge) returns 403/429, BullMQ would otherwise fail the job and
 * immediately run the next — hammering the same blocked responses. After a blocked
 * response, we pause all bazaar worker jobs until the cooldown elapses.
 */

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Pause duration after `fetchHtmlIso8859` / `postAuctionHtml` reports 403 or 429. */
export const BAZAAR_TIBIA_HTTP_COOLDOWN_MS = 120_000

let cooldownUntilMs = 0

export async function waitForBazaarTibiaHttpCooldown(
  nowMs: number = Date.now(),
): Promise<void> {
  const wait = cooldownUntilMs - nowMs
  if (wait <= 0) return
  console.warn(
    `[bazaar] Tibia HTTP cooldown: waiting ${Math.ceil(wait / 1000)}s before next bazaar job`,
  )
  await sleep(wait)
}

/**
 * Call from the worker when a job fails with an HTTP layer error from @tibia-true-face/tibia-official
 * (`bad status 403` / `bad status 429`).
 */
export function onBazaarTibiaHttpBlockedError(err: unknown): void {
  if (!(err instanceof Error)) return
  const m = err.message
  if (!/\bbad status (403|429)\b/.test(m)) return
  const until = Date.now() + BAZAAR_TIBIA_HTTP_COOLDOWN_MS
  cooldownUntilMs = Math.max(cooldownUntilMs, until)
  const code = /\b403\b/.test(m) ? '403' : '429'
  console.warn(
    `[bazaar] Tibia returned HTTP ${code} — pausing bazaar traffic for ${BAZAAR_TIBIA_HTTP_COOLDOWN_MS / 1000}s`,
  )
}
