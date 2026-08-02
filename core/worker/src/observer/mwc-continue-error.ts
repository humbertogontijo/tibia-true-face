/**
 * Thrown when the SS-window MWC poll succeeded but not all worlds have booted yet.
 * EMQ retries with fixed backoff; worker-log logs this as `job_continue` (no stack).
 */
export class ObserverMwcContinueError extends Error {
  readonly booted: string[]
  readonly pending: string[]
  readonly mode: string

  constructor(args: { booted: string[]; pending: string[]; mode: string }) {
    super(
      `observer_mwc_continue booted=${args.booted.length} pending=${args.pending.length} mode=${args.mode}`,
    )
    this.name = 'ObserverMwcContinueError'
    this.booted = args.booted
    this.pending = args.pending
    this.mode = args.mode
  }
}

export function isObserverMwcContinueError(error: unknown): error is ObserverMwcContinueError {
  return error instanceof ObserverMwcContinueError
}
