/**
 * LRU cache for composited outfit preview blob URLs + in-flight dedupe for the same key.
 * Keys should include look, addons, colours, mount, and direction — see {@link outfitPreviewCacheKey}.
 */

const MAX_ENTRIES = 64

const lruOrder: string[] = []
const blobByKey = new Map<string, string>()
const inflight = new Map<string, Promise<string | null>>()

function revokeAndDelete(key: string): void {
  const url = blobByKey.get(key)
  if (url) URL.revokeObjectURL(url)
  blobByKey.delete(key)
}

function touch(key: string): void {
  const i = lruOrder.indexOf(key)
  if (i >= 0) lruOrder.splice(i, 1)
  lruOrder.push(key)
}

function evictIfNeeded(): void {
  while (lruOrder.length > MAX_ENTRIES) {
    const oldest = lruOrder.shift()
    if (oldest) revokeAndDelete(oldest)
  }
}

export function outfitPreviewCacheKey(parts: {
  lookTypeId: number
  addons: number
  mountKey: string
  directionX: number
  head: number
  primary: number
  secondary: number
  detail: number
}): string {
  return [
    parts.lookTypeId,
    parts.addons,
    parts.mountKey,
    parts.directionX,
    parts.head,
    parts.primary,
    parts.secondary,
    parts.detail,
  ].join('|')
}

export function imageDataToObjectUrl(data: ImageData): Promise<string> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    canvas.width = data.width
    canvas.height = data.height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      reject(new Error('2d context unavailable'))
      return
    }
    ctx.putImageData(data, 0, 0)
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('toBlob failed'))
          return
        }
        resolve(URL.createObjectURL(blob))
      },
      'image/png',
      1,
    )
  })
}

/**
 * Returns a cached blob URL for `key`, or runs `factory`, stores the result, and returns it.
 * Concurrent callers for the same key share one `factory` run.
 */
export async function getOrCreatePreviewBlobUrl(
  key: string,
  factory: () => Promise<ImageData | null>,
): Promise<string | null> {
  const existing = blobByKey.get(key)
  if (existing) {
    touch(key)
    return existing
  }

  let p = inflight.get(key)
  if (!p) {
    p = (async () => {
      const data = await factory()
      if (!data) return null
      const url = await imageDataToObjectUrl(data)
      if (blobByKey.has(key)) {
        URL.revokeObjectURL(url)
        return blobByKey.get(key) ?? null
      }
      blobByKey.set(key, url)
      lruOrder.push(key)
      evictIfNeeded()
      touch(key)
      return url
    })().finally(() => {
      inflight.delete(key)
    })
    inflight.set(key, p)
  }
  return p
}
