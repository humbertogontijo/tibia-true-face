import { useEffect, useState } from 'react'

/**
 * Live clock for auction countdowns (1s). When `live` is false, time is fixed at mount — enough for ended listings.
 */
export function useAuctionEndNow(auctionEndIso: string | null, live: boolean): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!live) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [auctionEndIso, live])

  useEffect(() => {
    if (live) setNow(Date.now())
  }, [auctionEndIso, live])

  return now
}
