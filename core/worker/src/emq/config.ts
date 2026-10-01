/**
 * Application settings consumed by elephantmq workers ({@link WorkerOptions}, {@link Job} repeat / scheduler).
 * Env flags: `BAZAAR_SKIP_*`, `BAZAAR_POLL_REPEAT_EVERY_MS`, `BAZAAR_EMQ_*`, `BAZAAR_WORKER_CONCURRENCY`, `BOSS_CHANCES_*`, `API_WORKER_*_CONCURRENCY`.
 * Set `BAZAAR_SKIP_SCRAPE=1` only when Tibia HTTP should not run in this process (e.g. API-only deploy).
 */

function optionalEnvFlag(name: string): boolean {
  return process.env[name] === '1' || process.env[name] === 'true'
}

function optionalEnvPositiveInt(name: string, defaultValue: number): number {
  const v = process.env[name]
  if (v == null || v === '') return defaultValue
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : defaultValue
}

function optionalEnvIntAtLeast(name: string, defaultValue: number, min: number): number {
  const v = process.env[name]
  if (v == null || v === '') return defaultValue
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(min, Math.floor(n)) : defaultValue
}

/** Default bazaar POLL interval (ms); mapped to a UTC cron pattern in `buildBazaarPollSchedulerTemplate`. */
export const BAZAAR_POLL_DEFAULT_REPEAT_EVERY_MS = 5 * 60 * 1000

/**
 * Default {@link import('elephantmq').WorkerOptions.lockDuration} for long-running scraper handlers
 * (character trade, data domains, aggregation).
 */
export const EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS = 900_000

export const workerAppConfig = {
  bazaar: {
    /**
     * When set, skip the `tibia_official` worker pool (no bazaar poll/parse in this process).
     */
    skipScrape: optionalEnvFlag('BAZAAR_SKIP_SCRAPE'),
    poll: {
      /**
       * JobScheduler repeat interval; converted to a UTC cron `pattern` (`BAZAAR_POLL_REPEAT_EVERY_MS`, min 60s).
       */
      repeatEveryMs: optionalEnvIntAtLeast(
        'BAZAAR_POLL_REPEAT_EVERY_MS',
        BAZAAR_POLL_DEFAULT_REPEAT_EVERY_MS,
        60_000,
      ),
      /** exevo: exit during UTC server-save blockout (15m before – 5m after). */
      skipServerSaveGuard: optionalEnvFlag('BAZAAR_SKIP_SERVER_SAVE_GUARD'),
      /**
       * Optional cap on list pages per poll (0 = all). Use `BAZAAR_MAX_LIST_PAGES=5` for smoke tests only.
       */
      maxListPages: optionalEnvIntAtLeast('BAZAAR_MAX_LIST_PAGES', 0, 0),
    },
    /** Chunk size when enqueueing many parse jobs (Flow-style bulk adds). */
    flowProducer: {
      bulkChunkSize: 100,
    },
    /** Subset of elephantmq {@link import('elephantmq').WorkerOptions} for the `tibia_official` queue worker. */
    worker: {
      limiter: {
        /** At most `max` jobs promoted to active per `duration` window (default 1 job / 1s). */
        max: optionalEnvPositiveInt('BAZAAR_EMQ_RATE_LIMIT_MAX', 1),
        duration: optionalEnvPositiveInt('BAZAAR_EMQ_RATE_LIMIT_DURATION_MS', 1_000),
      },
      /** `WorkerOptions.maximumRateLimitDelay`; must cover longest post-403/429 rate-limit sleep (default 120s). */
      maximumRateLimitDelay: optionalEnvIntAtLeast(
        'BAZAAR_EMQ_MAX_RATE_LIMIT_DELAY_MS',
        120_000,
        1000,
      ),
      /**
       * After Tibia bazaar HTTP 403/429, {@link Worker.rateLimit} blocks this worker for
       * this many ms before the job is moved back to wait (default 120s). The EMQ limiter
       * (`BAZAAR_EMQ_RATE_LIMIT_*`) only paces steady-state throughput (~1 job/s).
       */
      httpBlockedCooldownMs: optionalEnvIntAtLeast(
        'BAZAAR_HTTP_BLOCKED_COOLDOWN_MS',
        120_000,
        0,
      ),
      /**
       * When the error is classified as Cloudflare’s JS challenge, use at least this
       * cooldown (default 120s). Falls back to {@link httpBlockedCooldownMs} when higher.
       */
      cloudflareChallengeCooldownMs: optionalEnvIntAtLeast(
        'BAZAAR_CLOUDFLARE_CHALLENGE_COOLDOWN_MS',
        120_000,
        0,
      ),
    },
  },

  rarityCatalog: {
    intervalHours: optionalEnvPositiveInt('BAZAAR_RARITY_CATALOG_INTERVAL_HOURS', 1),
    skip: optionalEnvFlag('BAZAAR_SKIP_RARITY_CATALOG_REBUILD'),
  },

  pointStats: {
    intervalHours: optionalEnvPositiveInt('BAZAAR_POINT_STATS_INTERVAL_HOURS', 2),
    skip: optionalEnvFlag('BAZAAR_SKIP_POINT_STATS_REBUILD'),
  },

  /**
   * Boss chances: tibiamaps kill-stats → `boss_appearance_state` / `boss_chances`.
   * - **Migrate** (`boss-chances-migrate`, after Drizzle): archive + current repos through
   *   latest; idempotent via watermarks. Skip with `BOSS_CHANCES_SKIP_MIGRATE=1`
   *   (also honors legacy `BOSS_CHANCES_SKIP_ARCHIVE_BACKFILL=1`).
   * - **Worker** (hourly cron): `latest.json` only for watermarked worlds.
   * `BOSS_CHANCES_HTTP_DELAY_MS` paces GitHub raw day fetches.
   */
  bossChances: {
    skipBootstrap: optionalEnvFlag('BOSS_CHANCES_SKIP_BOOTSTRAP'),
    /**
     * Skip migrate-time full kill-stats catch-up (history + gap fill).
     * Worker still runs when pool is enabled.
     */
    skipMigrate:
      optionalEnvFlag('BOSS_CHANCES_SKIP_MIGRATE') ||
      optionalEnvFlag('BOSS_CHANCES_SKIP_ARCHIVE_BACKFILL'),
    httpDelayMs: optionalEnvPositiveInt('BOSS_CHANCES_HTTP_DELAY_MS', 50),
  },

  observer: {
    skipBootstrap: optionalEnvFlag('OBSERVER_MWC_SKIP_BOOTSTRAP'),
    /** Hard ceiling after server save for aggressive MWC polling (default 3h). */
    pollMaxAfterSsMs: optionalEnvPositiveInt(
      'OBSERVER_MWC_POLL_MAX_AFTER_SS_MS',
      3 * 60 * 60 * 1000,
    ),
    /** Notification-id rises earlier than this after SS are treated as baseline, not boot (default 2m). */
    minBootAfterSsMs: optionalEnvPositiveInt(
      'OBSERVER_MWC_MIN_BOOT_AFTER_SS_MS',
      2 * 60 * 1000,
    ),
    /** Per-world poll delay SS → SS+2h (default 5s). */
    backoffAggressiveMs: optionalEnvPositiveInt(
      'OBSERVER_MWC_BACKOFF_AGGRESSIVE_MS',
      5_000,
    ),
    /** Per-world poll delay SS+2h → hard end (default 15s). */
    backoffCeilingMs: optionalEnvPositiveInt(
      'OBSERVER_MWC_BACKOFF_CEILING_MS',
      15_000,
    ),
  },
} as const
