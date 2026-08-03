/** Row key in `auction_worker_state` when a full past-auction list walk has finished. */
export const PAST_LIST_INGEST_STATE_KEY = 'bazaar:past-list-ingest:complete'

/** Tracks which past list page indices completed successfully (JSON number[]). */
export const PAST_LIST_PAGES_PROGRESS_KEY = 'bazaar:past-list-ingest:pages'

/**
 * @deprecated Cooperative archive complete flag. History/gap fill is now
 * `boss-chances-migrate` (watermarks on `boss_appearance_state`). Kept for
 * any external readers of old rows.
 */
export const TIBIAMAPS_ARCHIVE_BACKFILL_COMPLETE_KEY =
  'boss:tibiamaps-archive-backfill:complete'

/**
 * @deprecated See {@link TIBIAMAPS_ARCHIVE_BACKFILL_COMPLETE_KEY}.
 */
export const TIBIAMAPS_ARCHIVE_BACKFILL_WORLDS_KEY =
  'boss:tibiamaps-archive-backfill:worlds'
