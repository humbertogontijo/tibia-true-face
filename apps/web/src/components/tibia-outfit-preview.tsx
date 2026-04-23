'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { buildColorizedV1OutfitPreview } from '@/lib/tibiaOutfitColorize'
import {
  getOrCreatePreviewBlobUrl,
  outfitPreviewCacheKey,
} from '@/lib/tibiaOutfitPreviewCache'
import {
  outfitImageUrl,
  type AddonLevel,
  type TibiaOutfitColors,
} from '@/lib/outfitLookTypes'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export type TibiaOutfitPreviewProps = {
  lookTypeId: number
  addons: AddonLevel
  colors: TibiaOutfitColors
  /** Tibia client mount id (`mount_id`); enables mounted rider sprites + mount underlay when v1 assets exist. */
  mountId?: string | null
  /**
   * Pattern path `x` (1=north, 2=east, 3=south, 4=west). Default 3 (south) for list cards.
   */
  directionX?: number
  width: number
  height: number
  alt: string
  className?: string
}

/**
 * Renders an outfit preview from `public/v1/outfits/{id}/{z}_{y}_{x}.png` pairs
 * (base + `_template`), compositing OTClient-style addon Y-layers; falls back to
 * static.tibia.com trade sprites if local assets are missing.
 *
 * Shows a skeleton until a preview URL exists and the browser has finished loading/decoding
 * that image (`load` event).
 */
export function TibiaOutfitPreview({
  lookTypeId,
  addons,
  colors,
  mountId = null,
  directionX = 3,
  width,
  height,
  alt,
  className,
}: TibiaOutfitPreviewProps) {
  const [blobUrl, setBlobUrl] = useState<string | null | undefined>(undefined)
  const [imageLoaded, setImageLoaded] = useState(false)

  const cacheKey = useMemo(
    () =>
      outfitPreviewCacheKey({
        lookTypeId,
        addons,
        mountKey: mountId?.trim() ?? '',
        directionX,
        head: colors.head,
        primary: colors.primary,
        secondary: colors.secondary,
        detail: colors.detail,
      }),
    [
      lookTypeId,
      addons,
      mountId,
      directionX,
      colors.head,
      colors.primary,
      colors.secondary,
      colors.detail,
    ],
  )

  useEffect(() => {
    let cancelled = false
    setBlobUrl(undefined)
    setImageLoaded(false)

    void (async () => {
      try {
        const url = await getOrCreatePreviewBlobUrl(cacheKey, () =>
          buildColorizedV1OutfitPreview(lookTypeId, addons, colors, {
            mountId,
            directionX,
          }),
        )
        if (cancelled) return
        setBlobUrl(url)
      } catch {
        if (!cancelled) setBlobUrl(null)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [cacheKey])

  const fallbackSrc = outfitImageUrl(lookTypeId, addons)

  const showSkeleton = blobUrl === undefined || !imageLoaded 

  const onImageDecoded = () => {
    setImageLoaded(true)
  }

  return (
    <div
      className={cn(
        'grid grid-cols-1 grid-rows-1 place-items-stretch overflow-hidden',
        className,
      )}
      style={{ width, height }}
      aria-hidden={showSkeleton ? true : undefined}
    >
      {blobUrl !== undefined &&
        (blobUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- blob URL from canvas colorization
          <img
            src={blobUrl}
            width={width}
            height={height}
            alt={alt}
            className="col-start-1 row-start-1 h-full w-full min-h-0 min-w-0 object-contain object-bottom"
            onLoad={onImageDecoded}
            onError={onImageDecoded}
          />
        ) : (
          <Image
            src={fallbackSrc}
            alt={alt}
            width={width}
            height={height}
            className="col-start-1 row-start-1 h-full w-full min-h-0 min-w-0 object-contain object-bottom"
            unoptimized
            onLoad={onImageDecoded}
            onError={onImageDecoded}
          />
        ))}
      {showSkeleton ? (
        <Skeleton className="pointer-events-none col-start-1 row-start-1 z-[1] h-full w-full min-h-0 rounded-md" />
      ) : null}
    </div>
  )
}
