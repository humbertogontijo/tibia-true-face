/** Twitter-style 64-bit snowflake (timestamp + worker + sequence). */

const EPOCH = 1704067200000n // 2024-01-01 UTC
const WORKER_BITS = 5n
const SEQ_BITS = 12n
const MAX_SEQ = (1n << SEQ_BITS) - 1n

let lastTs = 0n
let seq = 0n

export function nextSnowflake(workerId = 1n): bigint {
  if (workerId < 0n || workerId >= 1n << WORKER_BITS) {
    throw new Error(`workerId must be 0..${(1n << WORKER_BITS) - 1n}`)
  }
  let ts = BigInt(Date.now())
  if (ts === lastTs) {
    seq = (seq + 1n) & MAX_SEQ
    if (seq === 0n) {
      while (BigInt(Date.now()) <= lastTs) {
        /* spin */
      }
      ts = BigInt(Date.now())
    }
  } else {
    seq = 0n
  }
  lastTs = ts
  const timePart = (ts - EPOCH) << (WORKER_BITS + SEQ_BITS)
  const workerPart = workerId << SEQ_BITS
  return timePart | workerPart | seq
}

export function snowflakeToString(id: bigint): string {
  return id.toString(36).toUpperCase()
}

export function snowflakeFromString(s: string): bigint {
  return BigInt(parseInt(s, 36))
}

/** Human-friendly token for Tibia comment (alphanumeric, fixed-ish length). */
export function newVerificationToken(): string {
  return snowflakeToString(nextSnowflake(1n))
}
