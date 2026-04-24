import { type Column, sql, type SQL } from 'drizzle-orm'
import { TIBIA_SERVER_SAVE_UTC_HOUR } from '@tibiagram/shared'

/**
 * First daily Tibia server-save instant (UTC) on or after `auction_end` (matches
 * {@link firstServerSaveUtcMsOnOrAfter} in JS). For `timestamp` columns holding UTC wall time.
 */
export function firstServerSaveOnOrAfterAuctionEndSql(col: Column | SQL): SQL {
  const h = TIBIA_SERVER_SAVE_UTC_HOUR
  return sql`(
    CASE
      WHEN (date_trunc('day', ${col}::timestamp AT TIME ZONE 'UTC') + interval '1 hour' * ${h}) < (${col}::timestamp AT TIME ZONE 'UTC')
      THEN (date_trunc('day', ${col}::timestamp AT TIME ZONE 'UTC') + interval '1 day' + interval '1 hour' * ${h})
      ELSE (date_trunc('day', ${col}::timestamp AT TIME ZONE 'UTC') + interval '1 hour' * ${h})
    END
  )`
}
