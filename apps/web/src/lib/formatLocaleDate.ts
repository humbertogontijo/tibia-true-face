/**
 * Formats dates using the runtime locale (browser in the client, typically server default on SSR).
 * Pass `undefined` as the locale so `Intl` uses the environment default.
 */
const dateTimeOptions: Intl.DateTimeFormatOptions = {
  dateStyle: 'medium',
  timeStyle: 'short',
}

const dateOptions: Intl.DateTimeFormatOptions = {
  dateStyle: 'medium',
}

export function formatLocaleDateTime(iso: string | null | undefined): string {
  if (iso == null || iso === '') return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleString(undefined, dateTimeOptions)
}

export function formatLocaleDate(iso: string | null | undefined): string {
  if (iso == null || iso === '') return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleDateString(undefined, dateOptions)
}

const dateTimeShortOptions: Intl.DateTimeFormatOptions = {
  dateStyle: 'short',
  timeStyle: 'short',
}

/** Shorter local date+time for dense UI (e.g. auction end in the past). */
export function formatLocaleDateTimeShort(iso: string | null | undefined): string {
  if (iso == null || iso === '') return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleString(undefined, dateTimeShortOptions)
}
