import { formatLocaleDateTime } from '@/lib/formatLocaleDate'

/** Urgency drives accent color on auction cards (green → amber → red). */
export type AuctionEndUrgency = 'ended' | 'critical' | 'soon' | 'comfortable'

export type AuctionEndDescription = {
  urgency: AuctionEndUrgency
  /** Primary line, e.g. "in 2d 5h" or "Ended · 3h ago" */
  primary: string
  /** Absolute local time for tooltips / accessibility */
  absoluteLabel: string
}

/** Bound `useTranslations('countdown')` or `getTranslations({ namespace: 'countdown' })`. */
export type AuctionCountdownT = (
  key: string,
  values?: Record<string, string | number>,
) => string

function pad2(n: number) {
  return n.toString().padStart(2, '0')
}

function formatAbsolute(iso: string): string {
  const s = formatLocaleDateTime(iso)
  return s === '—' ? iso : s
}

function dash(t?: AuctionCountdownT) {
  return t ? t('dash') : '—'
}

/**
 * Short positive duration for dense UI (no “in …” / “em …” prefix).
 * Uses `countdown.remain*` message keys.
 */
export function formatShortTimeRemaining(ms: number, t?: AuctionCountdownT): string {
  if (ms <= 0) return ''
  const totalSec = Math.floor(ms / 1000)
  const sec = totalSec % 60
  const totalMin = Math.floor(totalSec / 60)
  const min = totalMin % 60
  const totalH = Math.floor(totalMin / 60)
  const h = totalH % 24
  const d = Math.floor(totalH / 24)

  if (d > 0) {
    return t ? t('remainDaysHours', { d, h }) : `${d}d ${h}h`
  }
  if (totalH > 0) {
    return t ? t('remainHoursMinutes', { h: totalH, min: pad2(min) }) : `${totalH}h ${pad2(min)}m`
  }
  if (totalMin > 0) {
    return t ? t('remainMinutesSeconds', { min: totalMin, sec }) : `${totalMin}m ${sec}s`
  }
  return t ? t('remainSeconds', { sec }) : `${sec}s`
}

/** Compact positive duration (future). */
function formatInMs(ms: number, t?: AuctionCountdownT): string {
  if (ms <= 0) return ''
  const totalSec = Math.floor(ms / 1000)
  const sec = totalSec % 60
  const totalMin = Math.floor(totalSec / 60)
  const min = totalMin % 60
  const totalH = Math.floor(totalMin / 60)
  const h = totalH % 24
  const d = Math.floor(totalH / 24)

  if (d > 0) {
    return t ? t('inDaysHours', { d, h }) : `in ${d}d ${h}h`
  }
  if (totalH > 0) {
    return t ? t('inHoursMinutes', { h: totalH, min: pad2(min) }) : `in ${totalH}h ${pad2(min)}m`
  }
  if (totalMin > 0) {
    return t ? t('inMinutesSeconds', { min: totalMin, sec }) : `in ${totalMin}m ${sec}s`
  }
  return t ? t('inSeconds', { sec }) : `in ${sec}s`
}

/** How long ago an auction ended (past). */
function formatAgoMs(ms: number, t?: AuctionCountdownT): string {
  if (ms <= 0) return ''
  const totalSec = Math.floor(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const h = Math.floor(min / 60)
  const d = Math.floor(h / 24)
  if (d > 0) return t ? t('agoDays', { d }) : `${d}d ago`
  if (h > 0) return t ? t('agoHours', { h }) : `${h}h ago`
  if (min > 0) return t ? t('agoMinutes', { min }) : `${min}m ago`
  return t ? t('justNow') : 'just now'
}

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

export function describeAuctionEnd(
  iso: string | null,
  nowMs: number,
  t?: AuctionCountdownT,
): AuctionEndDescription {
  if (!iso) {
    return {
      urgency: 'ended',
      primary: dash(t),
      absoluteLabel: dash(t),
    }
  }
  const end = Date.parse(iso)
  if (Number.isNaN(end)) {
    return {
      urgency: 'ended',
      primary: dash(t),
      absoluteLabel: formatAbsolute(iso),
    }
  }

  const abs = formatAbsolute(iso)
  const delta = end - nowMs

  if (delta <= 0) {
    const ago = formatAgoMs(nowMs - end, t)
    return {
      urgency: 'ended',
      primary: t ? t('endedWithAgo', { ago }) : `Ended · ${formatAgoMs(nowMs - end)}`,
      absoluteLabel: abs,
    }
  }

  let urgency: AuctionEndUrgency
  if (delta < HOUR) urgency = 'critical'
  else if (delta < DAY) urgency = 'soon'
  else urgency = 'comfortable'

  return {
    urgency,
    primary: formatInMs(delta, t),
    absoluteLabel: abs,
  }
}
