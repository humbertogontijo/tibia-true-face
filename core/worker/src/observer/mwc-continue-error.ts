/**
 * Legacy helper — world jobs now re-enqueue with delay instead of throwing.
 * Kept for `isObserverMwcContinueError` log path compatibility.
 */
export class ObserverMwcContinueError extends Error {
  readonly booted: string[]
  readonly pending: string[]
  readonly mode: string
  readonly delayMs?: number

  constructor(args: {
    booted: string[]
    pending: string[]
    mode: string
    delayMs?: number
  }) {
    super(
      `observer_mwc_continue booted=${args.booted.length} pending=${args.pending.length} mode=${args.mode}`,
    )
    this.name = 'ObserverMwcContinueError'
    this.booted = args.booted
    this.pending = args.pending
    this.mode = args.mode
    this.delayMs = args.delayMs
  }
}

export function isObserverMwcContinueError(error: unknown): error is ObserverMwcContinueError {
  return error instanceof ObserverMwcContinueError
}
