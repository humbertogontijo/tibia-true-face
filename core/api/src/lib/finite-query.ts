/** Returns first `invalid_*` error key, or null if each optional numeric is absent or finite. */
export function firstInvalidFiniteOptional(
  pairs: readonly { key: string; value: number | undefined }[],
): string | null {
  for (const { key, value } of pairs) {
    if (value != null && !Number.isFinite(value)) {
      return `invalid_${key}`
    }
  }
  return null
}
