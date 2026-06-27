import { cn } from '@/lib/utils'

/**
 * Tibia Char Bazaar `ObjectAmount` overlay (see fixture `CVIcon` + `.ObjectAmount`).
 * 32px icon · ~11px bold white text · bottom-right · black outline · no background bar.
 * Our slots are 64px — font scales to 12px, offsets to 2px.
 */
export function BazaarItemAmountBadge({
  amount,
  className,
}: {
  amount: number
  className?: string
}) {
  if (!Number.isFinite(amount) || amount <= 1) return null

  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute top-auto left-auto right-[2px] bottom-[2px] z-10 block',
        'font-sans text-[12px] leading-none font-bold tabular-nums text-white',
        '[text-shadow:1px_1px_0_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000]',
        className,
      )}
    >
      {amount}
    </div>
  )
}
