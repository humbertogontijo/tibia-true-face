/** Row key in `auction_worker_state` when a full past-auction list walk has finished. */
export const PAST_LIST_INGEST_STATE_KEY = 'bazaar:past-list-ingest:complete'

/** Tracks which past list page indices completed successfully (JSON number[]). */
export const PAST_LIST_PAGES_PROGRESS_KEY = 'bazaar:past-list-ingest:pages'

/**
 * One-time tibiamaps archive backfill (2022-08-23 → 2025-12-04) finished.
 * @see https://github.com/tibiamaps/tibia-kill-stats-from-2022-08-23-to-2025-12-04
 */
export const TIBIAMAPS_ARCHIVE_BACKFILL_COMPLETE_KEY =
  'boss:tibiamaps-archive-backfill:complete'

/** JSON string[] of world names already rebuilt from the archive dump. */
export const TIBIAMAPS_ARCHIVE_BACKFILL_WORLDS_KEY =
  'boss:tibiamaps-archive-backfill:worlds'
