/** Row key in `auction_worker_state` when a full past-auction list walk has finished. */
export const PAST_LIST_INGEST_STATE_KEY = 'bazaar:past-list-ingest:complete'

/** Tracks which past list page indices completed successfully (JSON number[]). */
export const PAST_LIST_PAGES_PROGRESS_KEY = 'bazaar:past-list-ingest:pages'
