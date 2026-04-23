/**
 * Slow API routes (e.g. character compendium compare) and matching client `fetch` timeouts.
 * Bun.serve uses {@link LONG_HTTP_REQUEST_IDLE_TIMEOUT_SECONDS} for `idleTimeout` (seconds).
 */
export const LONG_HTTP_REQUEST_TIMEOUT_MS = 120_000

/** Bun `idleTimeout` is in whole seconds; keep aligned with {@link LONG_HTTP_REQUEST_TIMEOUT_MS}. */
export const LONG_HTTP_REQUEST_IDLE_TIMEOUT_SECONDS = LONG_HTTP_REQUEST_TIMEOUT_MS / 1000
