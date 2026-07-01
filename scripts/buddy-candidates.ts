/**
 * Bring Back a Buddy — auto-invite script.
 *
 * Discovers inactive characters via TibiaData highscores, verifies last_login,
 * and POSTs invites to Tibia account management until the run quota is reached.
 *
 * Edit DATA (session) and CONFIG (limits) below. No .env required.
 *
 * Usage:
 *   bun buddy-candidates
 */
import { appendFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import {
  fetchHighscoresFromTibiaData,
  fetchTibiaDataCharacter,
  fetchWorldsFromTibiaData,
  type TibiaDataHighscoreEntry,
  type TibiaDataWorldListEntry,
} from '@tibia-true-face/tibia-data'

// ---------------------------------------------------------------------------
// Data — your Tibia account session (edit before running)
// ---------------------------------------------------------------------------

const DATA = {
  /** Browser cookie header from tibia.com (logged-in account management session). */
  accountCookie:
    '',

  /** Your character name (selectedcharacter form field). */
  selectedCharacter: 'Zero Curse',
} as const

// ---------------------------------------------------------------------------
// Config — run limits and behavior
// ---------------------------------------------------------------------------

const CONFIG = {
  /** TibiaData last_login must be at least this many days ago. */
  minInactiveDays: 366,

  /** Stop after this many successful invites (Tibia max is 20 per 30 days). */
  maxSuccessfulInvites: 20,

  /** Delay between TibiaData /character lookups. */
  characterLookupDelayMs: 300,

  /** Delay between Tibia invite POSTs. */
  inviteDelayMs: 3000,

  /**
   * Highscore pages per world, walking from last page backward.
   * 0 = no cap (keep paging until quota or world exhausted).
   */
  maxPagesPerWorld: 0,

  /** Single world, or null for all worlds sorted by players online. */
  world: null as string | null,

  /** Log enriched candidates and skip invite POST (discovery-only). */
  dryRun: false,

  /** JSONL log: one line per eligible player we invite (or would invite in dry run). */
  logPath: '.local/buddy-invite.jsonl',

  /** Max response body chars stored in logs per invite. */
  inviteBodyLogMaxChars: 4000,

  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Safari/605.1.15',
} as const

const INVITE_URL =
  'https://www.tibia.com/account/?subtopic=accountmanagement&page=invitefriend&&step=createcharacterinvitation'

const INVITE_REFERER = INVITE_URL

// ---------------------------------------------------------------------------

type PendingCandidate = {
  name: string
  sourceWorld: string
  highscoreRank: number
}

type CandidateProfile = {
  name: string
  world: string | null
  level: number | null
  vocation: string | null
  lastLogin: string
  daysInactive: number
  accountStatus: string | null
  guildName: string | null
  accountCreated: string | null
  highscoreRank: number
  sourceWorld: string
}

type InviteOutcome =
  | 'success'
  | 'already_invited'
  | 'too_recent'
  | 'self_invite'
  | 'not_found'
  | 'auth_required'
  | 'cloudflare'
  | 'quota_reached'
  | 'rate_limited'
  | 'unknown'

type InviteResult = {
  outcome: InviteOutcome
  httpStatus: number
  messages: string[]
  bodySnippet: string
  plainTextPreview: string
  cfMitigated: boolean
  finalUrl: string | null
}

type RunStats = {
  invitesAttempted: number
  invitesSucceeded: number
  invitesFailed: number
  skippedNotFound: number
  skippedNoLastLogin: number
  skippedTooRecent: number
  skippedAlreadyTried: number
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function daysSince(d: Date): number {
  return Math.floor((Date.now() - d.getTime()) / (24 * 60 * 60 * 1000))
}

function ts(): string {
  return new Date().toISOString()
}

/** Progress / errors — stderr only, not written to log file. */
function trace(message: string, data?: Record<string, unknown>): void {
  if (data && Object.keys(data).length > 0) {
    console.error(`[${ts()}] ${message}`, data)
  } else {
    console.error(`[${ts()}] ${message}`)
  }
}

type CandidateLogEntry = {
  profile: CandidateProfile
  dryRun: boolean
  invite?: {
    outcome: InviteOutcome
    httpStatus: number
    messages: string[]
    plainTextPreview: string
    bodySnippet: string
    finalUrl: string | null
  }
}

/** Eligible players only — appended to CONFIG.logPath. */
async function logCandidate(entry: CandidateLogEntry): Promise<void> {
  const payload = { ts: ts(), event: 'candidate', ...entry }
  const line = JSON.stringify(payload)
  console.error(
    `[${payload.ts}] candidate ${entry.profile.name}` +
    (entry.dryRun ? ' (dry run)' : ` → ${entry.invite?.outcome ?? '?'}`),
    entry.profile,
  )
  await mkdir(dirname(CONFIG.logPath), { recursive: true })
  await appendFile(CONFIG.logPath, line + '\n', 'utf8')
}

function sortWorldsByPlayersOnline(
  entries: TibiaDataWorldListEntry[],
): TibiaDataWorldListEntry[] {
  return [...entries].sort((a, b) => {
    const onlineDiff = b.players_online - a.players_online
    if (onlineDiff !== 0) return onlineDiff
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  })
}

async function resolveWorlds(): Promise<string[]> {
  if (CONFIG.world) return [CONFIG.world]
  const res = await fetchWorldsFromTibiaData()
  const w = res.worlds
  return sortWorldsByPlayersOnline([
    ...w.regular_worlds,
    ...(w.tournament_worlds ?? []),
  ]).map((x) => x.name)
}

function pendingFromEntry(
  entry: TibiaDataHighscoreEntry,
  sourceWorld: string,
): PendingCandidate {
  return {
    name: entry.name,
    sourceWorld,
    highscoreRank: entry.rank,
  }
}

function decodeHtmlBody(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('iso-8859-1').decode(bytes)
  }
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractMessageLines(html: string): string[] {
  const messages: string[] = []
  const patterns = [
    /<div class="BoxContent"[^>]*>([\s\S]*?)<\/div>/gi,
    /<td[^>]*class="[^"]*Red[^"]*"[^>]*>([\s\S]*?)<\/td>/gi,
    /<td[^>]*class="[^"]*Green[^"]*"[^>]*>([\s\S]*?)<\/td>/gi,
    /<span class="FormError"[^>]*>([\s\S]*?)<\/span>/gi,
  ]
  for (const re of patterns) {
    let m: RegExpExecArray | null
    while ((m = re.exec(html)) !== null) {
      const text = htmlToPlainText(m[1] ?? '')
      if (text.length >= 8 && text.length <= 500) messages.push(text)
    }
  }
  return [...new Set(messages)]
}

/** Substring match (case-insensitive) for Tibia invite page responses. */
const INVITE_RESPONSE = {
  cloudflare: 'just a moment',
  authRequired: 'please enter your account',
  quotaReached: 'reached the monthly limit',
  alreadyInvited: 'invitation has already been sent to this character',
  selfInvite: 'you cannot invite yourself',
  tooRecent:
    'may only invite friends that have not logged into their accounts within the last 12 months',
  notFound: 'a character with this name does not exist',
  success: 'email has been sent',
} as const

function classifyInviteResponse(
  httpStatus: number,
  html: string,
  headers: Headers,
  finalUrl: string | null,
): Omit<InviteResult, 'plainTextPreview'> {
  const cfMitigated = headers.get('cf-mitigated') === 'challenge'
  const plain = htmlToPlainText(html)
  const messages = extractMessageLines(html)
  const bodySnippet = html.slice(0, CONFIG.inviteBodyLogMaxChars)
  const lower = plain.toLowerCase()
  const base = {
    httpStatus,
    messages,
    bodySnippet,
    cfMitigated,
    finalUrl,
  }

  if (cfMitigated || lower.includes(INVITE_RESPONSE.cloudflare)) {
    return { outcome: 'cloudflare', ...base }
  }

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes(INVITE_RESPONSE.authRequired) ||
    (finalUrl?.includes('subtopic=accountmanagement') === false &&
      finalUrl?.includes('login') === true)
  ) {
    return { outcome: 'auth_required', ...base }
  }

  if (httpStatus === 429) {
    return { outcome: 'rate_limited', ...base }
  }

  if (lower.includes(INVITE_RESPONSE.quotaReached)) {
    return { outcome: 'quota_reached', ...base }
  }

  if (lower.includes(INVITE_RESPONSE.alreadyInvited)) {
    return { outcome: 'already_invited', ...base }
  }

  if (lower.includes(INVITE_RESPONSE.selfInvite)) {
    return { outcome: 'self_invite', ...base }
  }

  if (lower.includes(INVITE_RESPONSE.tooRecent)) {
    return { outcome: 'too_recent', ...base }
  }

  if (lower.includes(INVITE_RESPONSE.notFound)) {
    return { outcome: 'not_found', ...base }
  }

  if (lower.includes(INVITE_RESPONSE.success)) {
    return { outcome: 'success', ...base }
  }

  return { outcome: 'unknown', ...base }
}

async function sendBuddyInvite(invitedName: string): Promise<InviteResult> {
  const body = new URLSearchParams({
    selectedcharacter: DATA.selectedCharacter,
    invitedcharactername: invitedName,
  })

  const res = await fetch(INVITE_URL, {
    method: 'POST',
    headers: {
      Accept:
        'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-GB,en-US;q=0.9,en;q=0.8',
      'Cache-Control': 'no-cache',
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: DATA.accountCookie,
      Origin: 'https://www.tibia.com',
      Pragma: 'no-cache',
      Referer: INVITE_REFERER,
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'same-origin',
      'User-Agent': CONFIG.userAgent,
    },
    body: body.toString(),
    redirect: 'follow',
    signal: AbortSignal.timeout(30_000),
  })

  const html = decodeHtmlBody(await res.arrayBuffer())
  const finalUrl = res.url
  const parsed = classifyInviteResponse(res.status, html, res.headers, finalUrl)

  return {
    ...parsed,
    plainTextPreview: htmlToPlainText(html).slice(0, 800),
  }
}

function assertConfig(): void {
  if (CONFIG.dryRun) return
  if (!DATA.accountCookie || DATA.accountCookie.includes('...')) {
    throw new Error(
      'Set DATA.accountCookie to your tibia.com session cookie (or CONFIG.dryRun = true)',
    )
  }
  if (!DATA.selectedCharacter.trim()) {
    throw new Error('Set DATA.selectedCharacter')
  }
}

async function main(): Promise<void> {
  assertConfig()

  const cutoff = new Date(
    Date.now() - CONFIG.minInactiveDays * 24 * 60 * 60 * 1000,
  )
  const worlds = await resolveWorlds()
  const stats: RunStats = {
    invitesAttempted: 0,
    invitesSucceeded: 0,
    invitesFailed: 0,
    skippedNotFound: 0,
    skippedNoLastLogin: 0,
    skippedTooRecent: 0,
    skippedAlreadyTried: 0,
  }

  trace('run.start', {
    selectedCharacter: DATA.selectedCharacter,
    maxSuccessfulInvites: CONFIG.maxSuccessfulInvites,
    dryRun: CONFIG.dryRun,
    worldCount: worlds.length,
    cutoffDate: formatDate(cutoff),
  })

  const seen = new Set<string>()
  const inviteAttempted = new Set<string>()
  const queue: PendingCandidate[] = []

  const quotaReached = () =>
    stats.invitesSucceeded >= CONFIG.maxSuccessfulInvites

  const tryInvite = async (
    profile: CandidateProfile,
  ): Promise<'success' | 'stop' | 'continue'> => {
    if (inviteAttempted.has(profile.name)) {
      stats.skippedAlreadyTried++
      return 'continue'
    }
    inviteAttempted.add(profile.name)

    if (CONFIG.dryRun) {
      await logCandidate({ profile, dryRun: true })
      return 'continue'
    }

    if (CONFIG.inviteDelayMs > 0) await sleep(CONFIG.inviteDelayMs)

    stats.invitesAttempted++
    const result = await sendBuddyInvite(profile.name)

    await logCandidate({
      profile,
      dryRun: false,
      invite: {
        outcome: result.outcome,
        httpStatus: result.httpStatus,
        messages: result.messages,
        plainTextPreview: result.plainTextPreview,
        bodySnippet: result.bodySnippet,
        finalUrl: result.finalUrl,
      },
    })

    if (result.outcome === 'success') {
      stats.invitesSucceeded++
      return quotaReached() ? 'stop' : 'continue'
    }

    stats.invitesFailed++

    if (result.outcome === 'auth_required' || result.outcome === 'cloudflare') {
      trace('run.abort', {
        reason: result.outcome,
        message: 'Refresh DATA.accountCookie and retry',
      })
      return 'stop'
    }

    if (result.outcome === 'rate_limited' || result.outcome === 'quota_reached') {
      trace('run.abort', {
        reason: result.outcome,
        message:
          result.outcome === 'quota_reached'
            ? 'Tibia 20 invites / 30 days limit reached'
            : undefined,
      })
      return 'stop'
    }

    return 'continue'
  }

  const tryEnrichAndInvite = async (
    pending: PendingCandidate,
  ): Promise<'stop' | 'continue'> => {
    if (quotaReached()) return 'stop'

    if (CONFIG.characterLookupDelayMs > 0) {
      await sleep(CONFIG.characterLookupDelayMs)
    }

    const result = await fetchTibiaDataCharacter(pending.name)
    if (!result) {
      stats.skippedNotFound++
      return 'continue'
    }

    const snap = result.snapshot

    for (const oc of snap.otherCharacters ?? []) {
      if (oc.deleted || seen.has(oc.name)) continue
      seen.add(oc.name)
      queue.push({
        name: oc.name,
        sourceWorld: pending.sourceWorld,
        highscoreRank: pending.highscoreRank,
      })
    }

    if (!snap.lastLogin) {
      stats.skippedNoLastLogin++
      return 'continue'
    }

    if (snap.lastLogin.getTime() > cutoff.getTime()) {
      stats.skippedTooRecent++
      return 'continue'
    }

    const profile: CandidateProfile = {
      name: snap.name ?? pending.name,
      world: snap.world,
      level: snap.level,
      vocation: snap.vocation,
      lastLogin: formatDate(snap.lastLogin),
      daysInactive: daysSince(snap.lastLogin),
      accountStatus: snap.accountStatus,
      guildName: snap.guildName,
      accountCreated: snap.accountCreated
        ? formatDate(snap.accountCreated)
        : null,
      highscoreRank: pending.highscoreRank,
      sourceWorld: pending.sourceWorld,
    }

    const inviteResult = await tryInvite(profile)
    if (inviteResult === 'stop') return 'stop'
    return 'continue'
  }

  const enqueueEntry = (entry: TibiaDataHighscoreEntry, sourceWorld: string) => {
    if (seen.has(entry.name)) return
    seen.add(entry.name)
    queue.push(pendingFromEntry(entry, sourceWorld))
  }

  outer: for (const world of worlds) {
    if (quotaReached()) break

    trace(`world ${world}`)

    let firstPageRes
    try {
      firstPageRes = await fetchHighscoresFromTibiaData(
        world,
        'experience',
        'all',
        1,
      )
    } catch (err) {
      trace('world.error', { world, error: String(err) })
      continue
    }

    const totalPages = firstPageRes.highscores.highscore_page.total_pages
    const pageCap =
      CONFIG.maxPagesPerWorld > 0
        ? Math.min(totalPages, CONFIG.maxPagesPerWorld)
        : totalPages
    const startPage = Math.max(1, totalPages - pageCap + 1)
    const pages: number[] = []
    for (let p = totalPages; p >= startPage; p--) pages.push(p)

    for (const page of pages) {
      if (quotaReached()) break outer

      let list: TibiaDataHighscoreEntry[]
      try {
        const res =
          page === 1
            ? firstPageRes
            : await fetchHighscoresFromTibiaData(
              world,
              'experience',
              'all',
              page,
            )
        list = res.highscores.highscore_list
      } catch (err) {
        trace('world.page.error', { world, page, error: String(err) })
        continue
      }

      for (const entry of list) {
        enqueueEntry(entry, world)
      }

      while (queue.length > 0) {
        if (quotaReached()) break outer
        const pending = queue.shift()!
        const step = await tryEnrichAndInvite(pending)
        if (step === 'stop') break outer
      }
    }
  }

  while (queue.length > 0 && !quotaReached()) {
    const pending = queue.shift()!
    const step = await tryEnrichAndInvite(pending)
    if (step === 'stop') break
  }

  trace('run.finish', { stats })

  console.error('\n--- summary ---')
  console.error(`Successful invites: ${stats.invitesSucceeded}/${CONFIG.maxSuccessfulInvites}`)
  console.error(`Invite attempts: ${stats.invitesAttempted} (${stats.invitesFailed} failed)`)
  console.error(
    `Skipped: ${stats.skippedTooRecent} recent, ${stats.skippedNoLastLogin} no last_login, ${stats.skippedNotFound} not found`,
  )
  console.error(`Log: ${CONFIG.logPath}`)
}

main().catch((err) => {
  trace('run.error', {
    error: err instanceof Error ? err.message : String(err),
  })
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
