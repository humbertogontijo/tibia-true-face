import { graphileWorkerSweepThresholdMs } from './lock-support'

/** Default: clear every lock on boot (single host). Set `GRAPHILE_BOOT_CLEAR_ALL_LOCKS=0` to only unlock workers whose locks exceed `GRAPHILE_WORKER_SWEEP_THRESHOLD`. */
export function graphileBootStaleLockSweepMs(): number {
  return process.env.GRAPHILE_BOOT_CLEAR_ALL_LOCKS === '0'
    ? graphileWorkerSweepThresholdMs()
    : 0
}
